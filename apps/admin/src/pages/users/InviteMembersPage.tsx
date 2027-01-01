// /users/invite: invite people by email (sprint-6/user-invitations, Decision Log #865). One person, or many people typed or read
// from a .csv or .xlsx. No account is created here: each person gets a link to the normal sign-up. The file is read in the browser,
// so the server only ever receives an array of addresses. A preview comes before anything is sent.
import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Link } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import {
  INVITATION_BATCH_MAX,
  INVITE_RESULT_LABEL,
  sendInvitations,
  type InviteBatchResponse,
} from "../../api/adminInvitations";
import { AdminApiError } from "../../api/adminClient";
import { analyseAddresses, readAddressFile, rowsToCsv, splitAddressText, TOO_MANY_MESSAGE } from "./invitationAddresses";
import "./users.css";
import "./invitations.css";

type Tab = "one" | "many";
const PREVIEW_ROWS = 20;
const ATTESTATION = "These people have asked to hear from Soccernity or are expecting this invitation.";

export default function InviteMembersPage() {
  const [tab, setTab] = useState<Tab>("one");
  const [single, setSingle] = useState("");
  const [text, setText] = useState("");
  const [fileAddresses, setFileAddresses] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<InviteBatchResponse | null>(null);
  // When "Try again" is used the failed addresses become the whole submission.
  const [retryList, setRetryList] = useState<string[] | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const analysis = useMemo(() => {
    if (retryList) return analyseAddresses(retryList);
    return analyseAddresses(tab === "one" ? splitAddressText(single).slice(0, 1) : [...splitAddressText(text), ...fileAddresses]);
  }, [tab, single, text, fileAddresses, retryList]);

  const n = analysis.valid.length;
  const tooMany = n > INVITATION_BATCH_MAX;
  const canSend = attested && n >= 1 && !tooMany && !busy;

  async function takeFile(file: File | undefined) {
    if (!file) return;
    setFileError(null);
    setFileNote(null);
    const read = await readAddressFile(file);
    if (!read.ok) {
      setFileAddresses([]);
      setFileName(null);
      setFileError(read.message);
      return;
    }
    setFileAddresses(read.addresses);
    setFileName(file.name);
    if (read.truncated) setFileNote("We read the first 5,000 rows of that file.");
  }
  const onPick = (e: ChangeEvent<HTMLInputElement>) => void takeFile(e.target.files?.[0]);
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void takeFile(e.dataTransfer.files?.[0]);
  };

  async function send() {
    if (!canSend) return;
    setBusy(true);
    setError(null);
    try {
      setOutcome(await sendInvitations(analysis.valid, true));
      setRetryList(null);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : "Couldn't send the invitations.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setOutcome(null);
    setRetryList(null);
    setSingle("");
    setText("");
    setFileAddresses([]);
    setFileName(null);
    setFileNote(null);
    setAttested(false);
  }

  function downloadSkipped() {
    if (!outcome) return;
    const rows = [
      ...analysis.invalid.map((i) => ({ email: i.value, detail: i.reason })),
      ...outcome.results
        .filter((r) => r.result !== "sent")
        .map((r) => ({ email: r.email, detail: r.error ? `${INVITE_RESULT_LABEL[r.result]} (${r.error})` : INVITE_RESULT_LABEL[r.result] })),
    ];
    const url = URL.createObjectURL(new Blob([rowsToCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "invitations-failed-and-skipped.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const header = (
    <>
      <AdminPageHeader title="Invite members" />
      <div className="rl-back">
        <Link to="/users">← Users</Link>
      </div>
    </>
  );

  if (outcome) {
    const failed = outcome.results.filter((r) => r.result === "failed");
    const notSent = outcome.results.filter((r) => r.result !== "sent").length + analysis.invalid.length;
    const skippedKinds = (["skipped_existing_user", "skipped_already_invited", "skipped_opted_out", "invalid"] as const).filter(
      (k) => outcome.counts[k] > 0,
    );
    return (
      <>
        {header}
        <div className="inv-page">
          <div className="inv-card" role="status" data-testid="invite-summary">
            <h2 className="inv-card__title">
              {outcome.counts.sent === 1 ? "1 invitation sent" : `${outcome.counts.sent} invitations sent`}
            </h2>
            <ul className="inv-summary">
              {skippedKinds.map((k) => (
                <li key={k}>
                  {outcome.counts[k]} · {INVITE_RESULT_LABEL[k]}
                </li>
              ))}
              {outcome.counts.failed > 0 ? <li>{outcome.counts.failed} · {INVITE_RESULT_LABEL.failed}</li> : null}
              {analysis.invalid.length > 0 ? <li>{analysis.invalid.length} · Left out before sending (not an email address)</li> : null}
              {outcome.duplicatesRemoved > 0 ? <li>{outcome.duplicatesRemoved} · Repeated addresses removed</li> : null}
            </ul>
            <div className="inv-actions">
              {notSent > 0 ? (
                <button type="button" className="inv-btn inv-btn--outline" onClick={downloadSkipped}>
                  Download the failed and skipped rows (.csv)
                </button>
              ) : null}
              {failed.length > 0 ? (
                <button
                  type="button"
                  className="inv-btn inv-btn--outline"
                  onClick={() => {
                    setRetryList(failed.map((f) => f.email));
                    setOutcome(null);
                  }}
                >
                  Try again
                </button>
              ) : null}
              <Link to="/users/invitations" className="inv-btn inv-btn--outline">
                See sent invitations
              </Link>
              <button type="button" className="inv-btn inv-btn--primary" onClick={reset}>
                Invite more people
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  const sendLabel = busy ? "Sending…" : tab === "one" && !retryList ? "Send invitation" : `Send ${n} ${n === 1 ? "invitation" : "invitations"}`;
  const previewRows = [
    ...analysis.valid.map((v) => ({ value: v, status: "Ready" })),
    ...analysis.invalid.map((i) => ({ value: i.value, status: i.reason })),
  ].slice(0, PREVIEW_ROWS);

  return (
    <>
      {header}
      <div className="inv-page">
        <p className="inv-note">
          Each person gets an email with a link to sign up. No account is created for them, and the usual age check, guardian
          consent and email verification still apply.
        </p>
        <div className="inv-tabs">
          {/* Only tabs may sit inside a tablist, so the link stands beside it. */}
          <div className="inv-tabs__list" role="tablist" aria-label="How many people to invite">
            {(["one", "many"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={`inv-tab${tab === t ? " inv-tab--active" : ""}`}
                onClick={() => {
                  setTab(t);
                  setRetryList(null);
                }}
              >
                {t === "one" ? "One person" : "Many people"}
              </button>
            ))}
          </div>
          <Link to="/users/invitations" className="inv-link inv-tabs__end">
            Sent invitations
          </Link>
        </div>

        {retryList ? (
          <p className="inv-note" data-testid="retry-note">
            Trying again with the {retryList.length} {retryList.length === 1 ? "address" : "addresses"} that couldn't be sent.
          </p>
        ) : tab === "one" ? (
          <div className="inv-field">
            <label htmlFor="inv-single">Email address</label>
            <input
              id="inv-single"
              type="email"
              className="inv-input"
              value={single}
              onChange={(e) => setSingle(e.target.value)}
              autoComplete="off"
            />
          </div>
        ) : (
          <>
            <div className="inv-field">
              <label htmlFor="inv-many">Email addresses</label>
              <textarea id="inv-many" className="inv-input inv-textarea" value={text} onChange={(e) => setText(e.target.value)} />
              <p className="inv-help">One address per line, or separated by commas.</p>
            </div>
            <div
              className={`inv-drop${dragging ? " inv-drop--over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              data-testid="drop-zone"
            >
              <p className="inv-drop__text">{fileName ? `${fileName} · ${fileAddresses.length} rows read` : "Drop a .csv or .xlsx file here"}</p>
              <button type="button" className="inv-btn inv-btn--outline" onClick={() => fileInput.current?.click()}>
                Choose a file
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".csv,.xlsx"
                className="inv-visually-hidden"
                aria-label="Choose a .csv or .xlsx file"
                onChange={onPick}
              />
              <p className="inv-help">
                Up to {INVITATION_BATCH_MAX} addresses, 1 MB. We use the column headed "email", or the first column of addresses.
              </p>
            </div>
            {fileError ? (
              <p className="inv-error" role="alert">
                {fileError}
              </p>
            ) : null}
            {fileNote ? <p className="inv-help">{fileNote}</p> : null}
          </>
        )}

        {analysis.total > 0 ? (
          <div className="inv-card" data-testid="preview">
            <h2 className="inv-card__title">Check before sending</h2>
            <p className="inv-counts">
              <span>{analysis.valid.length} ready</span>
              <span>{analysis.invalid.length} can't be used</span>
              <span>{analysis.duplicatesRemoved} repeated, removed</span>
            </p>
            {analysis.invalid.length > 0 ? (
              <p className="inv-help">Addresses that can't be used are left out. They are listed in the preview with the reason.</p>
            ) : null}
            <table className="inv-preview">
              <thead>
                <tr>
                  <th scope="col">Address</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((r, i) => (
                  <tr key={`${r.value}-${i}`}>
                    <td>{r.value}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {analysis.valid.length + analysis.invalid.length > PREVIEW_ROWS ? (
              <p className="inv-help">Showing the first {PREVIEW_ROWS}.</p>
            ) : null}
          </div>
        ) : null}

        {tooMany ? (
          <p className="inv-error" role="alert" data-testid="too-many">
            {TOO_MANY_MESSAGE}
          </p>
        ) : null}

        <label className="inv-check">
          <input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} />
          <span>{ATTESTATION}</span>
        </label>

        {error ? (
          <p className="inv-error" role="alert">
            {error}{" "}
            <button type="button" className="inv-link" onClick={send}>
              Try again
            </button>
          </p>
        ) : null}

        <div className="inv-actions">
          <button type="button" className="inv-btn inv-btn--primary" disabled={!canSend} aria-busy={busy} onClick={send}>
            {sendLabel}
          </button>
        </div>
      </div>
    </>
  );
}
