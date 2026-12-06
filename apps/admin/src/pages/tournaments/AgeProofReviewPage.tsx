// Review one age proof (TRN-3C). Frames: "Admin — Review" opened (7828:174765), approving (7828:174959), rejecting with a
// reason chosen (7828:175154) and with the reason menu open (7828:175362), someone else already decided (7828:175581) and
// the file could not be loaded (7828:175777). Route: /tournaments/age-proofs/:playerId. Moderator and superadmin only; an
// editor gets the same "not allowed" card as the queue.
//
// THE DOCUMENT. Loaded from the API's file route (GET /admin/tournaments/age-proofs/:playerId/file) with the admin bearer
// header, never from a stored URL, and asked for with `cache: "no-store"`. It is shown in the page from an object URL that
// this page makes and REVOKES when the page is left or the file is replaced. Nothing is put in localStorage or
// sessionStorage and no service worker is involved. Images show in an <img>, a PDF in an <iframe>; any other type the API
// might send is treated as a file that could not be shown.
//
// THE DATE OF BIRTH. The account's date of birth is shown beside the document, with the tournament's start date and its
// maximum age, so the reviewer can compare. The page never computes an age or an eligibility date. The account's own display
// name is in the API's response and is not typed, read or shown (the username, tournament and team are what is drawn).
//
// DECIDING. Approve is one press. Reject opens a panel in the page: a reason from the API's five (shown to the player as
// the API's own sentence, never typed here) and an optional staff note, which only staff ever read. A 409 (someone decided it
// first) or a 404 (it is no longer waiting) shows the API's message, with Approve and Reject switched off.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { AdminApiError, adminFetchBlob } from "../../api/adminClient";
import {
  AGE_PROOF_NOTE_MAX,
  AGE_PROOF_REJECT_LABELS,
  AGE_PROOF_REJECT_REASONS,
  ageProofFilePath,
  approveAgeProof,
  getAgeProof,
  rejectAgeProof,
  type AgeProofDetail,
  type AgeProofRejectReason,
} from "../../api/tournaments";
import "../contest/contest.css";
import "./tournaments.css";
import { NotAllowedCard } from "./AgeProofsQueuePage";
import { ErrorCallout, formatDay, formatWhen, messageOf, useCanReviewAgeProofs } from "./tournamentShared";

type FileState =
  | { status: "loading" }
  | { status: "ready"; url: string; kind: "image" | "pdf" }
  | { status: "error" };

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Loads the document and owns its object URL. The URL is revoked when the page unmounts, when the player changes, and
 * before a retry replaces it, so no copy of the document outlives the page.
 */
function useAgeProofFile(playerId: string, enabled: boolean): { file: FileState; retry: () => void } {
  const [file, setFile] = useState<FileState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    let url: string | null = null;
    setFile({ status: "loading" });
    adminFetchBlob(ageProofFilePath(playerId))
      .then(({ blob, contentType }) => {
        const type = contentType.split(";")[0].trim().toLowerCase();
        const kind = IMAGE_TYPES.includes(type) ? "image" : type === "application/pdf" ? "pdf" : null;
        if (!live || !kind) {
          if (live) setFile({ status: "error" });
          return;
        }
        url = URL.createObjectURL(blob);
        setFile({ status: "ready", url, kind });
      })
      .catch(() => {
        if (live) setFile({ status: "error" });
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [playerId, enabled, attempt]);

  return { file, retry };
}

export default function AgeProofReviewPage() {
  const canReview = useCanReviewAgeProofs();
  const { playerId = "" } = useParams();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<AgeProofDetail | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "loaded" | "gone" | "error" | "forbidden">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);
  // The API's words when a decision was refused, and whether the proof is no longer waiting (controls off).
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState<AgeProofRejectReason>("unreadable");
  const [note, setNote] = useState("");
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!canReview) return;
    let live = true;
    setLoadState("loading");
    getAgeProof(playerId)
      .then((d) => {
        if (!live) return;
        setDetail(d);
        setLoadState("loaded");
      })
      .catch((err: unknown) => {
        if (!live) return;
        if (err instanceof AdminApiError && err.status === 404) {
          setLoadError(err.message);
          setLoadState("gone");
        } else if (err instanceof AdminApiError && err.status === 403) setLoadState("forbidden");
        else {
          setLoadError(messageOf(err, "We couldn’t load this age proof."));
          setLoadState("error");
        }
      });
    return () => {
      live = false;
    };
  }, [canReview, playerId, attempt]);

  // The document is read once the details are known to be this reviewer's to open.
  const { file, retry: retryFile } = useAgeProofFile(playerId, canReview && loadState === "loaded" && !closed);

  if (!canReview || loadState === "forbidden") return <NotAllowedCard />;

  const back = (
    <div className="ct-back">
      <Link to="/tournaments/age-proofs">‹ Back to age proofs</Link>
    </div>
  );

  if (loadState === "loading") {
    return (
      <>
        <AdminPageHeader title="Tournaments" />
        <div className="ct-page">
          {back}
          <p className="ct-loading">Loading age proof…</p>
        </div>
      </>
    );
  }
  if (loadState === "gone" || loadState === "error" || !detail) {
    return (
      <>
        <AdminPageHeader title="Tournaments" />
        <div className="ct-page">
          {back}
          {loadError ? <ErrorCallout message={loadError} /> : null}
          {loadState === "error" ? (
            <button type="button" className="ct-link ct-link--button" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
          ) : null}
        </div>
      </>
    );
  }

  const who = detail.username ?? detail.publicName ?? "Unnamed player";

  async function decide(kind: "approve" | "reject") {
    setBusy(kind);
    setDecisionError(null);
    try {
      if (kind === "approve") await approveAgeProof(playerId);
      else await rejectAgeProof(playerId, reason, note.trim() || undefined);
      if (alive.current) navigate("/tournaments/age-proofs");
    } catch (err) {
      if (!alive.current) return;
      setDecisionError(messageOf(err, "We couldn’t save your decision. Please try again."));
      // 409 and 404: someone decided it first (or it left the queue). Nothing more to decide here.
      if (err instanceof AdminApiError && (err.status === 409 || err.status === 404)) {
        setClosed(true);
        setRejecting(false);
      }
    } finally {
      if (alive.current) setBusy(null);
    }
  }

  const locked = busy !== null || closed;

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        {back}
        <div>
          <h1 className="ct-title">Review age proof</h1>
          <p className="ct-note">
            Submitted {formatWhen(detail.submittedAt)} by {who}
          </p>
        </div>

        {decisionError ? <ErrorCallout message={decisionError} /> : null}

        <div className="tn-review">
          <div className="tn-review__doc">
            <div className="tn-viewer" aria-busy={file.status === "loading"}>
              {closed ? (
                <p className="ct-note">The document is no longer available.</p>
              ) : file.status === "loading" ? (
                <p className="ct-loading">Loading the document…</p>
              ) : file.status === "error" ? (
                <div className="tn-viewer__error" role="alert">
                  <p className="tn-viewer__title">The file could not be loaded</p>
                  <p className="ct-note">The age proof is still waiting. Try again, or ask the player to upload it again.</p>
                  <button type="button" className="ct-btn ct-btn--outline ct-btn--sm" onClick={retryFile}>
                    Try again
                  </button>
                </div>
              ) : file.kind === "image" ? (
                <img className="tn-viewer__image" src={file.url} alt={`Age proof document from ${who}`} />
              ) : (
                <iframe className="tn-viewer__pdf" src={file.url} title={`Age proof document from ${who}`} referrerPolicy="no-referrer" />
              )}
            </div>
            <p className="ct-note">Only moderators and superadmins can open this file.</p>
          </div>

          <div className="tn-review__side">
            <section className="ct-card" aria-labelledby="tn-check-title">
              <h2 className="ct-card__title" id="tn-check-title">
                Check the document against the account
              </h2>
              <dl className="tn-check">
                <dt>Username</dt>
                <dd>{who}</dd>
                <dt>Tournament</dt>
                <dd>{detail.tournament.name}</dd>
                <dt>Team</dt>
                <dd>{detail.teamName}</dd>
              </dl>
              <hr className="tn-check__rule" />
              <dl className="tn-check">
                <dt>Date of birth on the account</dt>
                <dd>{formatDay(detail.dateOfBirth)}</dd>
                <dt>Tournament start date</dt>
                <dd>{formatDay(detail.tournament.startDate)}</dd>
                <dt>Maximum age</dt>
                <dd>{detail.tournament.maxAgeYears}</dd>
              </dl>
            </section>

            {!rejecting ? (
              <div className="ct-form-actions">
                <button type="button" className="ct-btn ct-btn--primary" disabled={locked} onClick={() => void decide("approve")}>
                  {busy === "approve" ? "Approving…" : "Approve"}
                </button>
                <button type="button" className="ct-btn ct-btn--outline" disabled={locked} onClick={() => setRejecting(true)}>
                  Reject
                </button>
              </div>
            ) : (
              <section className="ct-card tn-reject" aria-labelledby="tn-reject-title">
                <h2 className="ct-card__title" id="tn-reject-title">
                  Reject this age proof
                </h2>
                <label className="ct-field">
                  <span className="ct-field__label">Reason shown to the player and guardian</span>
                  <select value={reason} disabled={busy !== null} onChange={(e) => setReason(e.target.value as AgeProofRejectReason)}>
                    {AGE_PROOF_REJECT_REASONS.map((code) => (
                      <option key={code} value={code}>
                        {AGE_PROOF_REJECT_LABELS[code]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="ct-field">
                  <span className="ct-field__label">Staff note (optional)</span>
                  <textarea
                    className="tn-paste"
                    value={note}
                    maxLength={AGE_PROOF_NOTE_MAX}
                    disabled={busy !== null}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                <p className="tn-counter">
                  Only staff see this note. {note.length} / {AGE_PROOF_NOTE_MAX}
                </p>
                <div className="ct-form-actions">
                  <button type="button" className="ct-btn ct-btn--primary" disabled={locked} onClick={() => void decide("reject")}>
                    {busy === "reject" ? "Rejecting…" : "Reject age proof"}
                  </button>
                  <button type="button" className="ct-btn ct-btn--outline" disabled={busy !== null} onClick={() => setRejecting(false)}>
                    Cancel
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
