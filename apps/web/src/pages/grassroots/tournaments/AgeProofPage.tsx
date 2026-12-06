// Grassroots -- Upload your age proof (TRN-3C). Frames: "Player — Age proof" empty (desktop 7823:171526, mobile
// 7823:171665), file chosen (7823:171716 / 7823:171860), uploading (7823:171916 / 7823:172061), submitted (7823:172118 /
// 7823:172257), approved (7823:172308 / 7823:172444), rejected unreadable (7823:172492 / 7823:172633), rejected date of
// birth (7823:172686 / 7823:172827), file too large (7823:172880 / 7823:173023), wrong file type (7823:173078 /
// 7823:173221) and error (7823:173276 / 7823:173424). Route: /grassroots/my-tournaments/:playerId/age-proof.
//
// Real data: GET /users/me/tournament-players (the registration, its age-proof status and the API's own rejection
// sentence) and POST /users/me/tournament-players/:playerId/age-proof (one multipart file, up to 5 MB, JPEG, PNG, WebP or
// PDF; the server checks the file's first bytes again).
//
// THE DOCUMENT IS NEVER KEPT. The page holds the chosen File in memory only until it is sent or removed. It makes no
// preview, no object URL, and writes nothing to localStorage, sessionStorage, IndexedDB or a cache. There is no service
// worker to cache it either (serviceWorker.test.ts). The file's name is shown on this page only, and is never logged.
//
// The sentence under a rejection is the API's `ageProofRejectSentence`, drawn as it comes (the reviewer's note is never
// sent to the player). The page does not say what the account's date of birth is: no route returns one. The five
// sentences are the API's; the frames draw two of them, the others use the same layout.
//
// Every string a child may read here carries the pending-legal-review tag and has a row in
// docs/pending-copy-manifest.md.
import { useRef, useState, type DragEvent } from "react";
import { Link, Navigate, useParams } from "react-router";
import LoadingState from "../../../components/loading/LoadingState";
import {
  AGE_PROOF_ACCEPT,
  AGE_PROOF_MAX_BYTES,
  AGE_PROOF_TYPES,
  uploadAgeProof,
  type MyTournamentPlayer,
} from "../../../api/tournamentPlayers";
import { TournamentsApiError } from "../../../api/tournaments";
import { getStoredAccessToken } from "../../../lib/session";
import "../GrassrootsPage.css";
import { SignInPrompt, useMyTournamentPlayers } from "./tournamentPlayerShared";
import { myTournamentsPath } from "./MyTournamentsPage";

// `message` is the server's own sentence when the server refused; a refusal the page itself caught has none.
type Problem = { kind: "too-large" | "wrong-type" | "error"; message: string | null };

// The rule the frames end both file refusals with, and the API's own sentence for them (AGE_PROOF_FILE_REFUSED_MESSAGE).
const FILE_RULE = "Please send a JPEG, PNG, WebP or PDF file of 5 MB or less.";

const TYPE_LABEL: Record<string, string> = { "application/pdf": "PDF", "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WEBP" };

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// The two words the API sends for a refusal it cannot tell apart in advance: 413 is the size, 400 is the file's kind.
function problemFrom(err: unknown): Problem {
  if (err instanceof TournamentsApiError) {
    if (err.status === 413) return { kind: "too-large", message: null };
    if (err.status === 400) return { kind: "wrong-type", message: err.message };
    return { kind: "error", message: err.message };
  }
  return { kind: "error", message: null };
}

function WhatWeAccept() {
  return (
    <section className="tp-card tp-card--static" aria-labelledby="tp-accept-title">
      <h2 className="tn-heading" id="tp-accept-title">
        What we accept
      </h2>
      <ul className="tp-bullets">
        <li>
          A photo or PDF of an official document that shows your date of birth, such as a birth certificate, passport or school record.
          [COPY PENDING LEGAL REVIEW]
        </li>
        <li>JPEG, PNG, WebP or PDF, up to 5 MB. [COPY PENDING LEGAL REVIEW]</li>
        <li>Only Soccernity staff see it, and it is deleted once it has been checked. [COPY PENDING LEGAL REVIEW]</li>
      </ul>
    </section>
  );
}

// The one error line under the drop zone or the chosen file. The two file refusals lead with their own sentence and end
// with the server's (or, for a file the page itself caught, the rule the API states); any other refusal is the server's
// own words, or the frame's sentence when the server could not be reached.
function ProblemLine({ problem }: { problem: Problem }) {
  return (
    <p className="tn-error" role="alert">
      {problem.kind === "too-large" && "This file is too large. "}
      {problem.kind === "wrong-type" && "This file type can’t be used. "}
      {problem.message ?? (problem.kind === "error" ? "We couldn’t upload your document. Please try again." : FILE_RULE)} [COPY PENDING LEGAL REVIEW]
    </p>
  );
}

function Uploader({ token, player, onSent }: { token: string; player: MyTournamentPlayer; onSent: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const uploading = percent !== null;

  function choose(next: File | undefined) {
    if (!next) return;
    // The server decides by the file's own bytes; these two checks only save a trip for an obvious mistake.
    if (next.size > AGE_PROOF_MAX_BYTES) {
      setFile(null);
      setProblem({ kind: "too-large", message: null });
    } else if (!(AGE_PROOF_TYPES as readonly string[]).includes(next.type)) {
      setFile(null);
      setProblem({ kind: "wrong-type", message: null });
    } else {
      setFile(next);
      setProblem(null);
    }
    // Let the same file be chosen again after it was removed.
    if (input.current) input.current.value = "";
  }

  async function send() {
    if (!file) return;
    setProblem(null);
    setPercent(0);
    try {
      await uploadAgeProof(token, player.id, file, setPercent);
      setFile(null);
      onSent();
    } catch (err) {
      setProblem(problemFrom(err));
    } finally {
      setPercent(null);
    }
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!uploading) choose(event.dataTransfer.files?.[0]);
  };

  return (
    <div className="tp-upload">
      <input
        ref={input}
        id="tp-file"
        className="tp-upload__input"
        type="file"
        accept={AGE_PROOF_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => choose(event.target.files?.[0])}
      />

      {file ? (
        <>
          <div className={`tp-card tp-card--static${problem ? " tp-card--error" : ""}`}>
            <div className="tp-file">
              <span className="tp-file__type" aria-hidden="true">
                {TYPE_LABEL[file.type] ?? "FILE"}
              </span>
              <span className="tp-file__text">
                <span className="tp-file__name">{file.name}</span>
                <span className="tn-meta">{sizeLabel(file.size)}</span>
              </span>
              {!uploading && (
                <button type="button" className="roster-button" onClick={() => setFile(null)} aria-label={`Remove ${file.name}`}>
                  Remove
                </button>
              )}
            </div>
            {uploading && (
              <div className="tp-progress">
                <progress value={percent ?? 0} max={100} aria-label="Upload progress" />
                <span className="tn-meta" role="status">
                  Uploading… {percent}% [COPY PENDING LEGAL REVIEW]
                </span>
              </div>
            )}
          </div>
          {problem && <ProblemLine problem={problem} />}
          <div>
            <button type="button" className="grassroots-btn grassroots-btn--primary grassroots-btn--inline" disabled={uploading} onClick={() => void send()}>
              {uploading ? "Uploading…" : problem ? "Try again" : "Upload"}
            </button>
          </div>
        </>
      ) : (
        <>
          <div
            className={`tp-drop${dragging ? " tp-drop--over" : ""}${problem ? " tp-drop--error" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
          >
            <span className="tp-drop__icon" aria-hidden="true">
              ↑
            </span>
            <p className="tn-meta">Choose a photo or PDF of your document, or drop it here. [COPY PENDING LEGAL REVIEW]</p>
            <button type="button" className="grassroots-btn grassroots-btn--primary grassroots-btn--inline" onClick={() => input.current?.click()}>
              Choose a file
            </button>
          </div>
          {problem && <ProblemLine problem={problem} />}
        </>
      )}
    </div>
  );
}

export default function AgeProofPage() {
  const { playerId = "" } = useParams();
  const token = getStoredAccessToken();
  const { state, players, reload, retry } = useMyTournamentPlayers(token);
  // After a successful upload the page shows "submitted" at once, then the list is read again for what the API says.
  const [justSent, setJustSent] = useState(false);
  // "Upload a different file" and "Upload a new one" open the chooser again.
  const [replacing, setReplacing] = useState(false);

  const back = (
    <Link to={myTournamentsPath} className="tn-back">
      ← My tournaments
    </Link>
  );

  if (!token) {
    return (
      <div className="grassroots-form">
        {back}
        <SignInPrompt title="Sign in to upload your age proof" body="Your age proof is private to you. Sign in to carry on." />
      </div>
    );
  }
  if (state === "loading") return <LoadingState variant="page" label="Loading…" />;
  if (state === "error") {
    return (
      <div className="grassroots-form">
        {back}
        <p className="grassroots-status grassroots-status--error" role="alert">
          Couldn&rsquo;t load this page. Please try again shortly.
        </p>
        <button type="button" className="grassroots-btn grassroots-btn--secondary grassroots-btn--inline" onClick={retry}>
          Try again
        </button>
      </div>
    );
  }

  const player = players.find((p) => p.id === playerId);
  // A registration that is not the person's, or one that no longer takes a proof, has nothing to do here.
  if (!player) return <Navigate to={myTournamentsPath} replace />;
  const status = justSent ? "submitted" : player.ageProofStatus;
  const open = player.clearance === "awaiting_age_proof";
  if (!open && status !== "submitted" && status !== "approved") return <Navigate to={myTournamentsPath} replace />;

  const rejected = status === "rejected" && player.ageProofRejectSentence;

  return (
    <div className="grassroots-form">
      {back}
      <header className="grassroots-form__header">
        <h1 className="grassroots-form__title">Upload your age proof</h1>
        <p className="grassroots-form__lede">
          {player.tournamentName} · {player.teamName}
        </p>
      </header>

      <WhatWeAccept />

      {status === "approved" && (
        <section className="tp-card tp-card--static" role="status">
          <h2 className="tn-heading">Your age proof is approved [COPY PENDING LEGAL REVIEW]</h2>
          <p className="tn-meta">
            We’ve deleted your document. You don’t need to do anything else for this step. [COPY PENDING LEGAL REVIEW]
          </p>
        </section>
      )}

      {status === "submitted" && !replacing && (
        <section className="tp-card tp-card--static" role="status">
          <h2 className="tn-heading">We’ve got your document [COPY PENDING LEGAL REVIEW]</h2>
          <p className="tn-meta">A member of staff will check it. We’ll tell you the result here. [COPY PENDING LEGAL REVIEW]</p>
          <div>
            <button type="button" className="roster-button" onClick={() => setReplacing(true)}>
              Upload a different file
            </button>
          </div>
        </section>
      )}

      {rejected && !replacing && (
        <section className="tp-card tp-card--static" role="alert">
          <h2 className="tn-heading">We couldn’t accept your document [COPY PENDING LEGAL REVIEW]</h2>
          <p className="tn-error">{player.ageProofRejectSentence} [COPY PENDING LEGAL REVIEW]</p>
          <div>
            <button type="button" className="grassroots-btn grassroots-btn--primary grassroots-btn--inline" onClick={() => setReplacing(true)}>
              Upload a new one
            </button>
          </div>
        </section>
      )}

      {open && (status === "none" || replacing || (status === "rejected" && !rejected)) && (
        <Uploader
          token={token}
          player={player}
          onSent={() => {
            setJustSent(true);
            setReplacing(false);
            void reload();
          }}
        />
      )}
    </div>
  );
}
