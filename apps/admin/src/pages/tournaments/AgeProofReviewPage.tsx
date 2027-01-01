// Review one age proof (TRN-3C). Frames: "Admin — Review" opened (7828:174765), approving (7828:174959), rejecting with a
// reason chosen (7828:175154) and with the reason menu open (7828:175362), someone else already decided (7828:175581) and
// the file could not be loaded (7828:175777). Route: /tournaments/age-proofs/:playerId. Moderator and superadmin only; an
// editor gets the same "not allowed" card as the queue.
//
// THE DOCUMENT. Loaded from the API's file route (GET /admin/tournaments/age-proofs/:playerId/file) with the admin bearer
// header, never from a stored URL, and asked for with `cache: "no-store"`. It is shown in the page from an object URL that
// this page makes and REVOKES when the page is left or the file is replaced. Nothing is put in localStorage or
// sessionStorage and no service worker is involved. Images show in an <img>; any other type the API might send is treated
// as a file that could not be shown. No frame is ever rendered (TRN-4N): the Admin site's Content-Security-Policy allows
// `blob:` in `img-src` only and keeps `frame-src 'none'` (render.yaml).
//
// A LEGACY PDF (TRN-4N). Age proofs are photos only now. A proof stored as a PDF before that (the detail's `fileType` is
// application/pdf) is NOT fetched or opened: the page says it cannot be approved and Reject stays available.
//
// APPROVE NEEDS A DOCUMENT THE REVIEWER HAS SEEN (TRN-4J1). Approving deletes the file, so Approve stays switched off until
// the image has actually displayed (its `load` has fired). If the file cannot be fetched or the
// image cannot display, the page says so and Approve stays off; Reject and "Suspected illegal imagery" are never gated on it.
//
// THE DATE OF BIRTH. The account's date of birth is shown beside the document, with the tournament's start date and its
// maximum age, so the reviewer can compare. The page never computes an age or an eligibility date.
//
// THE NAME ON THE ACCOUNT (TRN-3D3; frames 7843:176949, 7843:177609). The detail response's `accountName`, as the account
// holder typed it, is drawn in a "Name on the account" row with "Check it matches the document." It is shown here and
// nowhere else. It is a real name, so it is held only in this page's state and drawn in that one row: it is not logged,
// not put in a URL, a title, an alt text, an error message or browser storage.
//
// SUSPECTED ILLEGAL IMAGERY (TRN-3D3; frames 7843:177535 to 7843:178735). A secondary button below Approve and Reject (hidden
// while the Reject panel is open) opens the media review's SetAsideDialog with this page's words: the reason is required,
// 1 to 500 characters, and POST /admin/tournaments/age-proofs/:playerId/suspected-illegal sets the file aside. On success the
// page DROPS ITS COPY OF THE DOCUMENT (the object URL is revoked as the viewer closes), takes the decision buttons away and
// says "Set aside" with a link to the new record. A 409 (already decided, or already recorded) leaves the dialog open with
// Confirm switched off; a coded 403 shows the full-page not-vetted message; any other refusal says nothing was changed.
//
// NOT VETTED (frame 7843:179410). Every route here needs a child-safety-vetted admin. A coded 403 `child_safety_vetting_required`
// from the detail, the file or a decision shows the full-page message and no retry. Vetting is read from the code, never
// guessed from the role; any other 403 is still the role card.
//
// DECIDING. Approve opens a small confirm step first: "I have looked at the document. The name and date of birth on it match this
// player." has to be ticked before the dialog's Approve is on, and only that button sends the request (screen change only: the API
// and its rules are as they were). Cancel and Escape send nothing and give focus back to the page's Approve. Reject and
// Set aside have no such step. Reject opens a panel in the page: a reason from the API's five (shown to the player as
// the API's own sentence, never typed here) and an optional staff note, which only staff ever read. A 409 (someone decided it
// first) or a 404 (it is no longer waiting) shows the API's message, with Approve and Reject switched off.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import SectionTitle from "../../layout/SectionTitle";
import { AdminApiError, adminFetchBlob } from "../../api/adminClient";
import { errorCodeOf, isChildSafetyVettingRequiredError } from "../../api/moderation";
import { SUSPECTED_ILLEGAL_ALREADY_RECORDED_CODE } from "../../api/suspectedIllegal";
import {
  AGE_PROOF_ALREADY_DECIDED_CODE,
  AGE_PROOF_NOT_FOUND_CODE,
  AGE_PROOF_NOTE_MAX,
  AGE_PROOF_SET_ASIDE_REASON_MAX,
  AGE_PROOF_SET_ASIDE_REASON_MIN,
  AGE_PROOF_REJECT_LABELS,
  AGE_PROOF_REJECT_REASONS,
  ageProofFilePath,
  approveAgeProof,
  getAgeProof,
  rejectAgeProof,
  setAsideAgeProof,
  type AgeProofDetail,
  type AgeProofRejectReason,
} from "../../api/tournaments";
import "../contest/contest.css";
import "./tournaments.css";
import SetAsideDialog, { type SetAsideRefusal } from "../media-review/SetAsideDialog";
import { NotAllowedCard } from "./AgeProofsQueuePage";
import ConfirmStepDialog from "../../components/ConfirmStepDialog";
import { ErrorCallout, NotVettedNotice, formatDay, formatWhen, messageOf, useCanReviewAgeProofs } from "./tournamentShared";

type FileState =
  | { status: "loading" }
  // `display` is whether the browser has actually shown it: Approve waits for "shown" and never opens on "failed".
  | { status: "ready"; url: string; kind: "image"; display: "pending" | "shown" | "failed" }
  | { status: "error" }
  // A coded 403 child_safety_vetting_required: the page shows the full-page message, with no retry.
  | { status: "not-vetted" }
  // The page let go of its copy (the proof was set aside, or is no longer waiting). The object URL is already revoked.
  | { status: "cleared" };

// The words of the set-aside dialog for an age proof (frames 7843:177535 to 7843:177831). The reason is 1 to 500 characters.
const SET_ASIDE_EFFECTS = [
  "The file leaves normal review and the proof is marked rejected. The player and guardian see the standard rejection message.",
  "The file is kept safely. Only child-safety-vetted staff can open it.",
  "Nothing is reported to anyone. A report to a receiving body is made outside Soccernity, and you record it afterwards.",
];
const SET_ASIDE_HELP = `${AGE_PROOF_SET_ASIDE_REASON_MIN} to ${AGE_PROOF_SET_ASIDE_REASON_MAX} characters. The reason is saved with the record and is never shown to the player or guardian.`;
const ALREADY_DECIDED_LINE = "This age proof was already decided. Nothing was changed. Close this and reload the page to see the decision.";

/** What the dialog says about a refusal it can tell apart by the API's code; anything else falls through to its own lines. */
function setAsideRefusal(err: unknown): SetAsideRefusal | null {
  const code = errorCodeOf(err);
  if (code === AGE_PROOF_ALREADY_DECIDED_CODE) return { message: ALREADY_DECIDED_LINE, final: true };
  if (code === SUSPECTED_ILLEGAL_ALREADY_RECORDED_CODE) return { message: "This file has already been set aside.", final: true };
  if (code === AGE_PROOF_NOT_FOUND_CODE) {
    return { message: "This age proof is no longer waiting for review. Nothing was changed. Close this and reload the page.", final: true };
  }
  return null;
}

const LEGACY_PDF_TYPE = "application/pdf";
const APPROVE_CONFIRM_LABEL = "I have looked at the document. The name and date of birth on it match this player.";
const LEGACY_PDF_MESSAGE = "This is a PDF, which we no longer accept, so it can’t be approved. Reject it and ask for a photo.";
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Loads the document and owns its object URL. The URL is revoked when the page unmounts, when the player changes, and
 * before a retry replaces it, so no copy of the document outlives the page.
 */
function useAgeProofFile(
  playerId: string,
  enabled: boolean,
): { file: FileState; retry: () => void; markDisplay: (url: string, display: "shown" | "failed") => void } {
  const [file, setFile] = useState<FileState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // Reported by the <img> / <iframe> for the object URL it was given; a report for a URL no longer on the page is ignored.
  const markDisplay = useCallback((url: string, display: "shown" | "failed") => {
    setFile((prev) => {
      if (prev.status !== "ready" || prev.url !== url) return prev;
      // "failed" always wins (and is final until a retry); "shown" only follows "pending".
      if (display === "failed" ? prev.display === "failed" : prev.display !== "pending") return prev;
      return { ...prev, display };
    });
  }, []);

  useEffect(() => {
    // Turning the hook off runs the previous effect's cleanup first (which revokes the URL); then a shown file is dropped.
    if (!enabled) {
      setFile((prev) => (prev.status === "ready" ? { status: "cleared" } : prev));
      return;
    }
    let live = true;
    let url: string | null = null;
    setFile({ status: "loading" });
    adminFetchBlob(ageProofFilePath(playerId))
      .then(({ blob, contentType }) => {
        const type = contentType.split(";")[0].trim().toLowerCase();
        const kind = IMAGE_TYPES.includes(type) ? "image" : null;
        if (!live || !kind) {
          if (live) setFile({ status: "error" });
          return;
        }
        url = URL.createObjectURL(blob);
        setFile({ status: "ready", url, kind, display: "pending" });
      })
      .catch((err: unknown) => {
        if (live) setFile(isChildSafetyVettingRequiredError(err) ? { status: "not-vetted" } : { status: "error" });
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [playerId, enabled, attempt]);

  return { file, retry, markDisplay };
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
  // Not vetted: a coded 403 from any call on this page.
  const [notVetted, setNotVetted] = useState(false);
  // The dialog, and the id of the record once the file is set aside.
  const [asideOpen, setAsideOpen] = useState(false);
  const [recordId, setRecordId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [rejecting, setRejecting] = useState(false);
  // The confirm step before Approve, and the button that opens it (focus goes back there when it closes).
  const [confirmingApprove, setConfirmingApprove] = useState(false);
  const approveButton = useRef<HTMLButtonElement>(null);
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
        if (isChildSafetyVettingRequiredError(err)) setNotVetted(true);
        else if (err instanceof AdminApiError && err.status === 404) {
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
  // A legacy PDF proof is never fetched (TRN-4N).
  const legacyPdf = detail?.fileType === LEGACY_PDF_TYPE;
  const { file, retry: retryFile, markDisplay } = useAgeProofFile(playerId, canReview && loadState === "loaded" && !closed && !legacyPdf);

  if (!canReview || loadState === "forbidden") return <NotAllowedCard />;

  const back = (
    <div className="ct-back">
      <Link to="/tournaments/age-proofs">‹ Back to age proofs</Link>
    </div>
  );

  if (notVetted || file.status === "not-vetted") {
    return (
      <>
        <AdminPageHeader title="Tournaments" />
        <div className="ct-page">
          {back}
          <SectionTitle>Review age proof</SectionTitle>
          <NotVettedNotice />
        </div>
      </>
    );
  }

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

  // Approve is only possible once the document has displayed (see the header). The button is disabled too; this is the backstop.
  const documentShown = file.status === "ready" && file.display === "shown";

  async function decide(kind: "approve" | "reject") {
    if (kind === "approve" && !documentShown) return;
    setBusy(kind);
    setDecisionError(null);
    try {
      if (kind === "approve") await approveAgeProof(playerId);
      else await rejectAgeProof(playerId, reason, note.trim() || undefined);
      if (alive.current) navigate("/tournaments/age-proofs");
    } catch (err) {
      if (!alive.current) return;
      if (isChildSafetyVettingRequiredError(err)) {
        setNotVetted(true);
        return;
      }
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

  // The dialog's submit. The reason goes to the API and is not kept here afterwards. On success the document is let go of
  // (closed switches the file hook off, which revokes the object URL) and the decision controls go away.
  async function setAside(reasonText: string) {
    const created = await setAsideAgeProof(playerId, reasonText);
    if (!alive.current) return;
    setRecordId(created.id);
    setClosed(true);
    setRejecting(false);
    setAsideOpen(false);
    setDecisionError(null);
  }

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        {back}
        <div>
          <SectionTitle>Review age proof</SectionTitle>
          <p className="ct-note">
            Submitted {formatWhen(detail.submittedAt)} by {who}
          </p>
        </div>

        {decisionError ? <ErrorCallout message={decisionError} /> : null}

        {recordId ? (
          <div className="tn-banner" role="status">
            <p>
              Set aside. The file is kept and the proof is marked rejected.{" "}
              <Link to={`/moderation/suspected-illegal/${encodeURIComponent(recordId)}`}>Open the record</Link>
            </p>
          </div>
        ) : null}

        <div className="tn-review">
          <div className="tn-review__doc">
            <div className="tn-viewer" aria-busy={file.status === "loading"}>
              {closed || file.status === "cleared" ? (
                <p className="ct-note">The document is no longer available.</p>
              ) : legacyPdf ? (
                <p className="ct-note" role="alert">
                  {LEGACY_PDF_MESSAGE}
                </p>
              ) : file.status === "loading" ? (
                <p className="ct-loading">Loading the document…</p>
              ) : file.status === "error" || file.display === "failed" ? (
                <div className="tn-viewer__error" role="alert">
                  <p className="ct-note">We couldn’t show this document, so it can’t be approved. Try again, or reject it.</p>
                  <button type="button" className="ct-btn ct-btn--outline ct-btn--sm" onClick={retryFile}>
                    Try again
                  </button>
                </div>
              ) : (
                <img
                  className="tn-viewer__image"
                  src={file.url}
                  alt={`Age proof document from ${who}`}
                  onLoad={() => markDisplay(file.url, "shown")}
                  onError={() => markDisplay(file.url, "failed")}
                />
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
                <dt>Name on the account</dt>
                <dd>{detail.accountName ?? "Not on record"}</dd>
                <dd className="tn-check__hint">Check it matches the document.</dd>
                <dt>Date of birth on the account</dt>
                <dd>{formatDay(detail.dateOfBirth)}</dd>
                <dt>Tournament start date</dt>
                <dd>{formatDay(detail.tournament.startDate)}</dd>
                <dt>Maximum age</dt>
                <dd>{detail.tournament.maxAgeYears}</dd>
              </dl>
            </section>

            {recordId ? null : !rejecting ? (
              <div className="tn-set-aside">
              <div className="ct-form-actions">
                <button
                  ref={approveButton}
                  type="button"
                  className="ct-btn ct-btn--primary"
                  disabled={locked || !documentShown}
                  onClick={() => setConfirmingApprove(true)}
                >
                  {busy === "approve" ? "Approving…" : "Approve"}
                </button>
                <button type="button" className="ct-btn ct-btn--outline" disabled={locked} onClick={() => setRejecting(true)}>
                  Reject
                </button>
              </div>
              {closed ? null : (
                <>
                  <hr className="tn-set-aside__rule" />
                  <button type="button" className="ct-btn ct-btn--outline" disabled={busy !== null} onClick={() => setAsideOpen(true)}>
                    Suspected illegal imagery
                  </button>
                </>
              )}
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
      {confirmingApprove ? (
        <ConfirmStepDialog
          title="Approve this age proof?"
          checkboxLabel={APPROVE_CONFIRM_LABEL}
          confirmLabel="Approve"
          returnFocusTo={approveButton}
          onCancel={() => setConfirmingApprove(false)}
          onConfirm={() => {
            setConfirmingApprove(false);
            void decide("approve");
          }}
        />
      ) : null}
      {asideOpen ? (
        <SetAsideDialog
          noun="age proof"
          title="Set this age proof aside as suspected illegal imagery?"
          effects={SET_ASIDE_EFFECTS}
          reasonMin={AGE_PROOF_SET_ASIDE_REASON_MIN}
          reasonMax={AGE_PROOF_SET_ASIDE_REASON_MAX}
          help={SET_ASIDE_HELP}
          showCounter
          refusalFor={setAsideRefusal}
          onSubmit={setAside}
          onClose={() => setAsideOpen(false)}
          onRestricted={() => {
            setAsideOpen(false);
            setNotVetted(true);
          }}
        />
      ) : null}
    </>
  );
}
