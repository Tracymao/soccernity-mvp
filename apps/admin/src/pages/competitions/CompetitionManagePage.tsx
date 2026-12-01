// One competition -- GET /admin/competitions/:id and its writes (R115). What can be changed depends on
// the status (Decision Log #661): everything while Draft; later closing dates while Open or Closed;
// nothing once Scored, Judged, Published or Cancelled. A moderator only reads. Scoring, judging and
// publishing have no screens yet.
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import {
  getCompetition,
  transitionCompetition,
  updateCompetition,
  type CompetitionDetail,
} from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import { useAsyncData } from "../contest/contestShared";
import TwoFactorDialog from "../two-factor/TwoFactorDialog";
import "../two-factor/twoFactor.css";
import CompetitionFields from "./CompetitionFields";
import CompetitionFixtures from "./CompetitionFixtures";
import ExtendDatesCard, { canExtend } from "./ExtendDatesCard";
import { formFromCompetition, toPatch, validate } from "./competitionForm";
import {
  CompetitionStatusPill,
  ErrorCallout,
  MECHANISM_LABELS,
  TYPE_LABELS,
  useCanManageCompetitions,
} from "./competitionShared";
import { formatLondon } from "./londonTime";

const messageOf = (err: unknown) =>
  err instanceof AdminApiError ? err.message : "Something went wrong. Please try again.";

type Action = "open" | "close" | "cancel";

const DIALOGS: Record<Action, { title: string; body: string; confirm: string }> = {
  open: {
    title: "Open this competition?",
    body: "Its status changes to Open. After that you can only move closing dates later. Nothing else, including fixtures, can be changed.",
    confirm: "Open competition",
  },
  close: {
    title: "Close entries?",
    body: "Entries close now, even if the closing date has not arrived. You cannot reopen them.",
    confirm: "Close entries",
  },
  cancel: {
    title: "Cancel this competition?",
    body: "It is marked Cancelled and cannot be restarted. It is not deleted.",
    confirm: "Cancel competition",
  },
};

function ConfirmDialog({
  action,
  name,
  busy,
  onConfirm,
  onClose,
}: {
  action: Action;
  name: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const copy = DIALOGS[action];
  return (
    <TwoFactorDialog titleId="cp-confirm-title" title={copy.title} onClose={onClose} locked={busy}>
      <p className="cp-dialog-text">
        <strong>{name}</strong>
      </p>
      <p className="cp-dialog-text">{copy.body}</p>
      <div className="tf-actions">
        <button type="button" className="tf-btn tf-btn--outline" onClick={onClose} disabled={busy}>
          Go back
        </button>
        <button type="button" className="tf-btn tf-btn--primary" onClick={onConfirm} disabled={busy}>
          {busy ? "Working…" : copy.confirm}
        </button>
      </div>
    </TwoFactorDialog>
  );
}

function Details({ competition }: { competition: CompetitionDetail }) {
  const rows: [string, string][] = [
    ["Competition name", competition.name],
    ["Competition type", TYPE_LABELS[competition.type]],
    ["Mechanism", MECHANISM_LABELS[competition.mechanism]],
    ...(competition.customScoringText
      ? ([["Custom scoring method", competition.customScoringText]] as [string, string][])
      : []),
    ["Entry brief", competition.entryBrief],
    ["Opens", formatLondon(competition.opensAt)],
    ["Closes", formatLondon(competition.closesAt)],
    ...(competition.votingClosesAt
      ? ([["Voting closes", formatLondon(competition.votingClosesAt)]] as [string, string][])
      : []),
    ["Entries allowed per player", String(competition.maxEntriesPerUser)],
    ["Public Competition leaderboard", competition.leaderboardVisible ? "Shown" : "Hidden"],
  ];
  return (
    <section className="ct-card" aria-labelledby="cp-details-title">
      <h2 className="ct-card__title" id="cp-details-title">
        Details
      </h2>
      <dl className="cp-details">
        {rows.map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Summary({ competition }: { competition: CompetitionDetail }) {
  const history: [string, string | null][] = [
    ["Created", competition.createdAt],
    ["Opened", competition.openedAt],
    ["Closed", competition.closedAt],
    ["Results ready", competition.resultsReadyAt],
    ["Published", competition.publishedAt],
    ["Cancelled", competition.cancelledAt],
  ];
  return (
    <section className="ct-card" aria-label="Summary">
      <div className="ct-card__head">
        <CompetitionStatusPill status={competition.status} />
        <span className="ct-action-hint">Entries: {competition.entryCount}</span>
      </div>
      <div className="ct-meta">
        {history
          .filter(([, at]) => at)
          .map(([label, at]) => (
            <span key={label}>
              {label}: {formatLondon(at)}
            </span>
          ))}
      </div>
      <p className="ct-note">Times are UK time (Europe/London).</p>
    </section>
  );
}

function DraftForm({
  competition,
  busy,
  onDirty,
  onSave,
}: {
  competition: CompetitionDetail;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (patch: ReturnType<typeof toPatch>) => void;
}) {
  const [original] = useState(() => formFromCompetition(competition));
  const [values, setValues] = useState(original);
  const errors = validate(values);
  const valid = Object.keys(errors).length === 0;
  const dirty = JSON.stringify(values) !== JSON.stringify(original);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid) return;
    const patch = toPatch(values, original);
    if (Object.keys(patch).length > 0) onSave(patch);
  }

  return (
    <form className="ct-form-card" onSubmit={submit} noValidate aria-label="Edit draft">
      <CompetitionFields
        values={values}
        errors={errors}
        onChange={(next) => {
          setValues(next);
          onDirty(JSON.stringify(next) !== JSON.stringify(original));
        }}
      />
      <div className="ct-form-actions">
        <button type="submit" className="ct-btn ct-btn--primary" disabled={busy || !dirty || !valid}>
          Save changes
        </button>
        {dirty && !valid ? <span className="ct-action-hint">Check the fields marked above.</span> : null}
      </div>
    </form>
  );
}

function Manage({ initial }: { initial: CompetitionDetail }) {
  const canManage = useCanManageCompetitions();
  const [competition, setCompetition] = useState(initial);
  const [dialog, setDialog] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  // Bumped after a save, so the forms restart from what the server now holds.
  const [version, setVersion] = useState(0);

  const { id, status } = competition;
  const draft = status === "draft";
  const editingDraft = canManage && draft;
  const extend = canExtend(competition);
  const canClose = status === "open";
  const canCancel = draft || status === "open" || status === "closed";

  async function write(call: () => Promise<CompetitionDetail>, done: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setCompetition(await call());
      setVersion((v) => v + 1);
      setDirty(false);
      setNotice(done);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
      setDialog(null);
    }
  }

  const DONE: Record<Action, string> = {
    open: "Competition opened.",
    close: "Entries closed.",
    cancel: "Competition cancelled.",
  };

  return (
    <>
      <div className="ct-top-row">
        <h1 className="ct-title">{competition.name}</h1>
        {canManage && canCancel ? (
          <div className="ct-top-actions">
            {draft ? (
              <button
                type="button"
                className="ct-btn ct-btn--primary"
                disabled={busy || dirty}
                onClick={() => setDialog("open")}
              >
                Open competition
              </button>
            ) : null}
            {canClose ? (
              <button type="button" className="ct-btn ct-btn--primary" disabled={busy} onClick={() => setDialog("close")}>
                Close entries
              </button>
            ) : null}
            <button type="button" className="ct-btn ct-btn--outline" disabled={busy} onClick={() => setDialog("cancel")}>
              Cancel competition
            </button>
          </div>
        ) : null}
      </div>
      {editingDraft && dirty ? <p className="ct-note">Save your changes before opening.</p> : null}
      {!canManage ? <p className="ct-note">View only. Editors and superadmins manage competitions.</p> : null}
      {error ? <ErrorCallout message={error} /> : null}
      {notice ? (
        <p className="ct-success" role="status">
          {notice}
        </p>
      ) : null}

      <Summary competition={competition} />

      {editingDraft ? (
        <DraftForm
          key={version}
          competition={competition}
          busy={busy}
          onDirty={setDirty}
          onSave={(patch) => void write(() => updateCompetition(id, patch), "Saved.")}
        />
      ) : (
        <Details competition={competition} />
      )}

      {competition.type === "prediction" ? (
        <CompetitionFixtures
          competition={competition}
          editable={editingDraft}
          onChanged={(next) => {
            setError(null);
            setNotice(null);
            setCompetition(next);
          }}
        />
      ) : null}

      {canManage && (extend.closes || extend.voting) ? (
        <ExtendDatesCard
          key={version}
          competition={competition}
          busy={busy}
          onSave={(patch) => void write(() => updateCompetition(id, patch), "New dates saved.")}
        />
      ) : null}

      {dialog ? (
        <ConfirmDialog
          action={dialog}
          name={competition.name}
          busy={busy}
          onClose={() => setDialog(null)}
          onConfirm={() => void write(() => transitionCompetition(id, dialog), DONE[dialog])}
        />
      ) : null}
    </>
  );
}

export default function CompetitionManagePage() {
  const { id = "" } = useParams();
  const { data, loading, error, errorStatus, reload } = useAsyncData(() => getCompetition(id), [id]);

  return (
    <>
      <AdminPageHeader title="Competitions" />
      <div className="ct-page">
        <div className="ct-back">
          <Link to="/competitions">← Competitions</Link>
        </div>
        {loading ? <p className="ct-loading">Loading the competition…</p> : null}
        {errorStatus === 404 ? (
          <div className="ct-card">
            <h2 className="ct-card__title">Competition not found</h2>
            <p className="ct-note">No competition matches that id.</p>
          </div>
        ) : error ? (
          <div>
            <ErrorCallout message={error} />
            <button type="button" className="ct-link ct-link--button" onClick={reload}>
              Try again
            </button>
          </div>
        ) : null}
        {!loading && data && data.id === id ? <Manage key={id} initial={data} /> : null}
      </div>
    </>
  );
}
