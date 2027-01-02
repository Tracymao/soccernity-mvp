// Progression (TRN-4C frames 10a to 10f): who goes through from the finished group or league stage into the next one. POST
// .../stages/:stageId/progression, first as a preview (nothing is saved), then applied. The API counts the places and the best runners
// up from the stage settings; the blockers (disputed matches, matches not confirmed, a tie nobody has broken, already applied) are
// 409s whose words are shown as they come, with a way to the screen that fixes each one.
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { errorCode, runProgression, type ProgressionResult } from "../../../api/tournamentMatches";
import { AdminApiError } from "../../../api/adminClient";
import type { TournamentDetail } from "../../../api/tournaments";
import TwoFactorDialog from "../../two-factor/TwoFactorDialog";
import "../../two-factor/twoFactor.css";
import { ErrorCallout } from "../tournamentShared";
import { TournamentFrame, WritesClosed, isTournamentFinished, refusalText, useWorksMatches } from "./matchShared";
import SectionTitle from "../../../layout/SectionTitle";

interface Blocked { code: string | null; message: string; blockers: Array<{ groupLabel: string | null; fromPosition: number }> }

function blockedFrom(err: unknown): Blocked {
  const body = err instanceof AdminApiError && typeof err.body === "object" && err.body !== null ? (err.body as { blockers?: unknown }) : {};
  const list = Array.isArray(body.blockers) ? body.blockers : [];
  return {
    code: errorCode(err),
    message: refusalText(err),
    blockers: list
      .filter((b): b is { groupLabel: string | null; fromPosition: number } => typeof b === "object" && b !== null && typeof (b as { fromPosition?: unknown }).fromPosition === "number")
      .map((b) => ({ groupLabel: b.groupLabel ?? null, fromPosition: b.fromPosition })),
  };
}

function ProgressionBody({ t }: { t: TournamentDetail }) {
  const works = useWorksMatches();
  const closed = isTournamentFinished(t);
  const [params] = useSearchParams();
  const first = t.stages.find((s) => s.id === params.get("stage")) ?? t.stages[0];
  const [stageId, setStageId] = useState(first?.id ?? "");
  const [areaId, setAreaId] = useState(params.get("area") ?? "");
  const [result, setResult] = useState<ProgressionResult | null>(null);
  const [applied, setApplied] = useState(false);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const stage = t.stages.find((s) => s.id === stageId);
  const perArea = stage?.scope === "per_area";
  const needsArea = perArea && areaId === "";

  async function run(preview: boolean) {
    if (!stage || needsArea) return;
    setBusy(true);
    setBlocked(null);
    try {
      const res = await runProgression(t.id, stage.id, { ...(perArea ? { areaId } : {}), preview });
      setResult(res);
      setApplied(!preview);
      setConfirm(false);
    } catch (err) {
      setBlocked(blockedFrom(err));
      setResult(null);
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }
  const reset = () => { setResult(null); setApplied(false); setBlocked(null); };

  if (!works) return <ErrorCallout message="Your role cannot run progression." />;
  if (t.stages.length === 0) return <div className="ct-card"><h2 className="ct-card__title">No stages yet</h2></div>;

  return (
    <>
      <div className="ct-top-row"><SectionTitle>Progression</SectionTitle></div>
      <WritesClosed closed={closed}>
      <div className="tn-filters">
        <label className="ct-field">
          <span className="ct-field__label">Stage</span>
          <select value={stageId} onChange={(e) => { setStageId(e.target.value); setAreaId(""); reset(); }}>
            {t.stages.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
          </select>
        </label>
        {perArea ? (
          <label className="ct-field">
            <span className="ct-field__label">{t.areaLabel}</span>
            <select value={areaId} onChange={(e) => { setAreaId(e.target.value); reset(); }}>
              <option value="">Choose…</option>
              {t.areas.map((a) => (<option key={a.id} value={a.id}>{a.name}</option>))}
            </select>
          </label>
        ) : null}
        <button type="button" className="ct-btn ct-btn--outline" disabled={busy || needsArea} onClick={() => void run(true)}>{busy && !applied ? "Working…" : "Preview"}</button>
        <button type="button" className="ct-btn ct-btn--primary" disabled={busy || !result || applied} onClick={() => setConfirm(true)}>Apply progression</button>
      </div>
      </WritesClosed>
      {needsArea ? <p className="ct-note">Choose a {t.areaLabel.trim().toLowerCase() || "area"} first.</p> : null}

      {blocked ? (
        <section className="ct-card" role="alert" data-testid="progression-blocked" data-code={blocked.code ?? ""}>
          <h2 className="ct-card__title">Progression is blocked</h2>
          <p className="tn-note-text">{blocked.message}</p>
          {blocked.blockers.length > 0 ? (
            <ul className="tm-list">
              {blocked.blockers.map((b, i) => (<li key={i}><span>{b.groupLabel ?? "Table"}</span><span className="ct-cell--secondary">level at place {b.fromPosition}</span></li>))}
            </ul>
          ) : null}
          <p className="ct-note">
            {blocked.code === "progression_tie_unresolved" ? <Link className="ct-link" to={`/tournaments/${t.id}/standings`}>Set the order in the standings</Link> : null}
            {blocked.code === "progression_disputed" || blocked.code === "progression_not_confirmed" ? <Link className="ct-link" to={`/tournaments/${t.id}/matches`}>Go to the matches</Link> : null}
          </p>
        </section>
      ) : null}

      {result ? (
        <section className="ct-card" aria-label="Who goes through" data-testid="progression-result">
          <h2 className="ct-card__title">{applied ? "Progression applied" : "Preview: who goes through"}</h2>
          <p className="ct-note">{result.advances.length} {result.advances.length === 1 ? "team goes" : "teams go"} through; {result.slotsFilled} waiting {result.slotsFilled === 1 ? "place is" : "places are"} filled.</p>
          <ul className="tm-list">
            {result.advances.map((a) => (
              <li key={a.entryId}>
                <span>{a.teamName ?? "Team"}</span>
                <span className="ct-cell--secondary">{[a.groupLabel, a.kind === "best" ? "best runner-up" : `place ${a.fromPosition}`].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
          {applied ? <p className="ct-note"><Link className="ct-link" to={`/tournaments/${t.id}/matches`}>See the next round</Link></p> : null}
        </section>
      ) : null}

      {confirm ? (
        <TwoFactorDialog titleId="prog-confirm" title="Apply progression?" onClose={() => setConfirm(false)} locked={busy}>
          <p className="ct-note">The teams shown go into the next stage’s waiting places. It can only be applied once for this stage here.</p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" disabled={busy} onClick={() => setConfirm(false)}>Not yet</button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => void run(false)}>{busy ? "Working…" : "Apply progression"}</button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </>
  );
}

export default function ProgressionPage() {
  return <TournamentFrame active="standings">{(t) => <ProgressionBody t={t} />}</TournamentFrame>;
}
