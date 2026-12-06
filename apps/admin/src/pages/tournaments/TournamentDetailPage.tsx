// One tournament -- GET /admin/tournaments/:id and its actions (TRN-2A). Frames: "7 Detail" in nine states: Draft with
// Open blocked (7786:168313), blocked by the start date only (7786:168537), ready to open (7786:168756), Open
// (7786:168975), Registration closed (7786:169199), Cancelled (7786:169411), Cancel confirmation (7786:169643), the
// large sample with 20 areas and 2 stages (7786:170022) and the moderator view (7786:170229).
//
// Who can do what mirrors the API: editor and superadmin act, a moderator only views. A control a role cannot use
// is NOT rendered (not disabled). Open is the one control drawn disabled, for everyone who may act, with the reasons
// listed in a callout: the API refuses it until there is a start date after today, an area and a stage.
//
// What can be changed here is what the frames draw: the start date, and the status actions (Open, Close
// registration, Reopen registration, Cancel). Areas and stages are set on Create; the API can add and edit them
// later, but no frame draws that, so there is no control for it (reported in TRN-2C).
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import AdminPageHeader from "../../layout/AdminPageHeader";
import { getTournament, transitionTournament, updateStartDate, type TournamentDetail } from "../../api/tournaments";
import { useAsyncData } from "../contest/contestShared";
import TwoFactorDialog from "../two-factor/TwoFactorDialog";
import "../two-factor/twoFactor.css";
import {
  ErrorCallout,
  FORMAT_LABELS,
  StatusPill,
  formatDay,
  lowerLabel,
  messageOf,
  openBlockers,
  placeLine,
  scopeLabel,
  useCanManageTournaments,
} from "./tournamentShared";

type Action = "open" | "close-registration" | "reopen-registration" | "cancel";

export default function TournamentDetailPage() {
  const { id = "" } = useParams();
  const canManage = useCanManageTournaments();
  const { data, loading, error, errorStatus, reload } = useAsyncData(() => getTournament(id), [id]);
  // What the last action returned; it replaces the loaded copy until the page is loaded again.
  const [fresh, setFresh] = useState<TournamentDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [dateDraft, setDateDraft] = useState<string | null>(null);

  useEffect(() => setFresh(null), [id]);
  const t = fresh ?? data;

  async function run(work: () => Promise<TournamentDetail>) {
    setBusy(true);
    setActionError(null);
    try {
      setFresh(await work());
      setDateDraft(null);
      setConfirmCancel(false);
    } catch (err) {
      setActionError(messageOf(err));
      setConfirmCancel(false);
    } finally {
      setBusy(false);
    }
  }
  const act = (action: Action) => run(() => transitionTournament(id, action));

  const back = (
    <div className="ct-back">
      <Link to="/tournaments">← Tournaments</Link>
    </div>
  );

  if (loading && !t) {
    return (
      <>
        <AdminPageHeader title="Tournaments" />
        <div className="ct-page">
          {back}
          <p className="ct-loading">Loading tournament…</p>
        </div>
      </>
    );
  }
  if (!t) {
    return (
      <>
        <AdminPageHeader title="Tournaments" />
        <div className="ct-page">
          {back}
          {error ? <ErrorCallout message={errorStatus === 404 ? "Tournament not found." : error} /> : null}
          {errorStatus !== 404 ? (
            <button type="button" className="ct-link ct-link--button" onClick={reload}>
              Try again
            </button>
          ) : null}
        </div>
      </>
    );
  }

  const label = lowerLabel(t.areaLabel);
  const editable = canManage && (t.status === "draft" || t.status === "open");
  const blockers = t.status === "draft" ? openBlockers(t) : [];
  const dateValue = dateDraft ?? t.startDate ?? "";
  const dateChanged = dateValue !== "" && dateValue !== (t.startDate ?? "");

  return (
    <>
      <AdminPageHeader title="Tournaments" />
      <div className="ct-page">
        {back}

        <div className="tn-head">
          <div>
            <div className="tn-head__title">
              <h2>{t.name}</h2>
              <StatusPill tournament={t} />
            </div>
            <dl className="tn-facts">
              <dt>Where</dt>
              <dd>{placeLine(t)}</dd>
              <dt>Time zone</dt>
              <dd>{t.timezone}</dd>
              <dt>Areas are called</dt>
              <dd>{t.areaLabel}</dd>
              <dt>Maximum player age on the start date</dt>
              <dd>{t.maxAgeYears}</dd>
            </dl>
          </div>
          {canManage ? (
            <div className="ct-form-actions">
              {t.status === "draft" ? (
                <button
                  type="button"
                  className="ct-btn ct-btn--primary"
                  disabled={busy || blockers.length > 0}
                  onClick={() => void act("open")}
                >
                  Open
                </button>
              ) : null}
              {t.status === "open" && t.registrationOpen ? (
                <button type="button" className="ct-btn ct-btn--outline" disabled={busy} onClick={() => void act("close-registration")}>
                  Close registration
                </button>
              ) : null}
              {t.status === "open" && !t.registrationOpen ? (
                <button type="button" className="ct-btn ct-btn--outline" disabled={busy} onClick={() => void act("reopen-registration")}>
                  Reopen registration
                </button>
              ) : null}
              {t.status === "draft" || t.status === "open" ? (
                <button type="button" className="ct-btn ct-btn--outline" disabled={busy} onClick={() => setConfirmCancel(true)}>
                  Cancel tournament
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {actionError ? <ErrorCallout message={actionError} /> : null}

        {canManage && blockers.length > 0 ? (
          <div className="ct-callout ct-callout--alert" role="note">
            <span className="ct-callout__bar" aria-hidden />
            <ul className="tn-blocked">
              <strong>Open is not available yet</strong>
              {blockers.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {t.status === "cancelled" ? (
          <p className="ct-note">This tournament is cancelled. It cannot be reopened.</p>
        ) : null}

        <section className="ct-card" aria-labelledby="tn-start-title">
          <h2 className="ct-card__title" id="tn-start-title">
            Start date
          </h2>
          {editable ? (
            <form
              className="tn-inline"
              onSubmit={(e) => {
                e.preventDefault();
                if (dateChanged) void run(() => updateStartDate(id, dateValue));
              }}
            >
              <label className="ct-field">
                <span className="ct-field__label">Start date</span>
                <input type="date" value={dateValue} onChange={(e) => setDateDraft(e.target.value)} />
              </label>
              <button type="submit" className="ct-btn ct-btn--outline" disabled={busy || !dateChanged}>
                Save start date
              </button>
            </form>
          ) : (
            <p className="ct-note">{formatDay(t.startDate)}</p>
          )}
          <p className="ct-note">The start date is when ages are counted from. A tournament cannot open without one.</p>
        </section>

        <section className="ct-card" aria-labelledby="tn-stages-title">
          <h2 className="ct-card__title" id="tn-stages-title">
            Stages
          </h2>
          {t.stages.length === 0 ? (
            <p className="ct-note">No stages yet. Add at least one stage to open the tournament.</p>
          ) : (
            <div className="tn-stack">
              {t.stages.map((stage, index) => (
                <div className="tn-stage-row" key={stage.id}>
                  <span className="tn-stage-row__number" aria-hidden>
                    {index + 1}
                  </span>
                  <strong>{stage.name}</strong>
                  <span className="tn-stage-row__meta">
                    {scopeLabel(stage.scope, t.areaLabel)} · {FORMAT_LABELS[stage.format]}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="ct-card" aria-labelledby="tn-areas-title">
          <h2 className="ct-card__title" id="tn-areas-title">
            Teams by {label}
          </h2>
          {t.areas.length === 0 ? (
            <p className="ct-note">{`Nothing here yet. Add at least one ${label} to open the tournament.`}</p>
          ) : (
            <>
              <p className="ct-note">
                {t.entryCounts.submitted} submitted · {t.entryCounts.approved} approved
              </p>
              <div className="ct-table tn-areas" role="table" aria-label={`Teams by ${label}`}>
                <div className="ct-table__row ct-table__row--head" role="row">
                  <span role="columnheader">{t.areaLabel}</span>
                  <span role="columnheader" className="tn-num">
                    Submitted
                  </span>
                  <span role="columnheader" className="tn-num">
                    Approved
                  </span>
                  <span aria-hidden />
                </div>
                {t.areas.map((area) => (
                  <div className="ct-table__row" role="row" key={area.id}>
                    <span className="ct-cell--primary" role="cell">
                      {area.name}
                    </span>
                    <span className="ct-cell--secondary tn-num" role="cell">
                      {area.entryCounts.submitted}
                    </span>
                    <span className="ct-cell--secondary tn-num" role="cell">
                      {area.entryCounts.approved}
                    </span>
                    <span role="cell">
                      <Link
                        className="ct-link"
                        to={`/tournaments/${t.id}/entries?area=${encodeURIComponent(area.id)}`}
                        aria-label={`View entries for ${area.name}`}
                      >
                        View entries ›
                      </Link>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="ct-action-row">
            <Link className="ct-btn ct-btn--outline" to={`/tournaments/${t.id}/entries`}>
              All entries
            </Link>
          </div>
        </section>
      </div>

      {confirmCancel ? (
        <TwoFactorDialog titleId="tn-cancel-title" title="Cancel this tournament?" onClose={() => setConfirmCancel(false)} locked={busy}>
          <p className="ct-note">
            {t.name} will be marked as cancelled and registration will close. Entries still in play are withdrawn. This
            cannot be undone.
          </p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" disabled={busy} onClick={() => setConfirmCancel(false)}>
              Keep tournament
            </button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => void act("cancel")}>
              {busy ? "Working…" : "Cancel tournament"}
            </button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </>
  );
}

