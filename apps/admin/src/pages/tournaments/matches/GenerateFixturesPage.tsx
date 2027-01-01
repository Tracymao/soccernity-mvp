// Generate fixtures for one stage (TRN-4C frames 3a to 3f). POST .../stages/:stageId/generate (one area) or .../generate-all (every
// area of a per-area stage), first as a preview, then applied. The server draws the groups, byes and rounds; nothing here
// computes a format. A 409 `fixtures_exist` opens the Replace confirmation (frame 3e); `fixtures_replace_blocked` (results exist),
// `fixtures_too_few_entries` and a stage that is not set up are shown as refusals with the API's own words (frames 3f).
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { generateAllFixtures, generateFixtures, errorCode, SEED_MAX, type GenerateAllArea, type GenerateResult } from "../../../api/tournamentMatches";
import type { TournamentDetail } from "../../../api/tournaments";
import TwoFactorDialog from "../../two-factor/TwoFactorDialog";
import "../../two-factor/twoFactor.css";
import { ErrorCallout } from "../tournamentShared";
import { TournamentFrame, WritesClosed, isTournamentFinished, refusalText, useWorksMatches } from "./matchShared";
import SectionTitle from "../../../layout/SectionTitle";

type Outcome =
  | { kind: "one"; result: GenerateResult }
  | { kind: "all"; areas: GenerateAllArea[]; matches: number; preview: boolean };

const REFUSAL_TITLES: Record<string, string> = {
  fixtures_too_few_entries: "There are fewer than two teams to draw",
  fixtures_replace_blocked: "Results already exist, so the fixtures cannot be replaced",
  fixtures_qualifiers_too_many: "The stage settings do not work for this many teams",
  stage_previous_not_applied: "The earlier stage has not been applied yet",
  stage_area_required: "Choose which to draw",
};

function PreviewBody({ result }: { result: GenerateResult }) {
  const s = result.summary;
  return (
    <div className="tm-preview-group">
      <p className="ct-note" data-testid="generate-summary">
        {s.entries} {s.entries === 1 ? "team" : "teams"}, {s.matches} {s.matches === 1 ? "match" : "matches"}
        {s.rounds > 0 ? `, ${s.rounds} ${s.rounds === 1 ? "round" : "rounds"}` : ""}
        {s.byes > 0 ? `, ${s.byes} ${s.byes === 1 ? "bye" : "byes"}` : ""}
        {s.groups.length > 0 ? `. Groups of ${s.groups.join(", ")}` : ""}
        {s.knockoutSize ? `. Knockout field of ${s.knockoutSize}` : ""}
        {s.qualifiers !== null ? ` (${s.qualifiers} qualify)` : ""}.
      </p>
      <ul className="tm-list">
        {result.matches.map((m, i) => (
          <li key={`${m.matchNumber ?? i}-${i}`}>
            <span>
              {m.matchNumber !== null ? `${m.matchNumber}. ` : ""}
              {m.home.teamName ?? m.home.slot ?? "To be decided"} v {m.away.teamName ?? m.away.slot ?? "To be decided"}
            </span>
            <span className="ct-cell--secondary">{[m.groupLabel, m.roundLabel ?? (m.round !== null ? `Round ${m.round}` : null)].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GenerateBody({ t }: { t: TournamentDetail }) {
  const works = useWorksMatches();
  const closed = isTournamentFinished(t);
  const [params] = useSearchParams();
  const first = t.stages.find((s) => s.id === params.get("stage")) ?? t.stages[0];
  const [stageId, setStageId] = useState(first?.id ?? "");
  const [areaId, setAreaId] = useState("");
  const [seed, setSeed] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<{ title: string | null; message: string } | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  // Whether the request the Replace dialog interrupted was a preview or the real thing, so Replace repeats the same one.
  const [pendingPreview, setPendingPreview] = useState(true);

  const stage = t.stages.find((s) => s.id === stageId);
  const perArea = stage?.scope === "per_area";
  const seedValid = seed === "" || (seed.length <= SEED_MAX && /^[\w .:-]+$/.test(seed));

  async function run(preview: boolean, replace = false) {
    if (!stage) return;
    setBusy(true);
    setError(null);
    try {
      if (perArea && areaId === "") {
        const res = await generateAllFixtures(t.id, stage.id, { preview, ...(seed ? { seed } : {}), ...(replace ? { replace } : {}) });
        setOutcome({ kind: "all", areas: res.areas, matches: res.matches, preview: res.preview });
      } else {
        const res = await generateFixtures(t.id, stage.id, {
          preview,
          ...(perArea ? { areaId } : {}),
          ...(seed ? { seed } : {}),
          ...(replace ? { replace } : {}),
        });
        setOutcome({ kind: "one", result: res });
      }
      setApplied(!preview);
      setConfirmReplace(false);
    } catch (err) {
      const code = errorCode(err);
      if (code === "fixtures_exist" && !replace) {
        setPendingPreview(preview);
        setConfirmReplace(true);
      } else {
        setConfirmReplace(false);
        setError({ title: code ? (REFUSAL_TITLES[code] ?? null) : null, message: refusalText(err) });
        setOutcome(null);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!works) return <ErrorCallout message="Your role cannot generate fixtures." />;
  if (t.stages.length === 0) {
    return (
      <div className="ct-card">
        <h2 className="ct-card__title">No stages yet</h2>
        <p className="ct-note">A stage must be added to the tournament before fixtures can be drawn.</p>
      </div>
    );
  }

  const previewed = outcome !== null && !applied;
  return (
    <>
      <div className="ct-top-row">
        <SectionTitle>Generate fixtures</SectionTitle>
      </div>
      <WritesClosed closed={closed}>
      <section className="ct-card" aria-labelledby="gen-title">
        <h2 className="ct-card__title" id="gen-title">
          Stage
        </h2>
        <div className="tm-form-row">
          <label className="ct-field">
            <span className="ct-field__label">Stage</span>
            <select value={stageId} onChange={(e) => { setStageId(e.target.value); setAreaId(""); setOutcome(null); setApplied(false); setError(null); }}>
              {t.stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {perArea ? (
            <label className="ct-field">
              <span className="ct-field__label">{t.areaLabel}</span>
              <select value={areaId} onChange={(e) => { setAreaId(e.target.value); setOutcome(null); setApplied(false); }}>
                <option value="">Every {t.areaLabel.trim().toLowerCase() || "area"}</option>
                {t.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="ct-field">
            <span className="ct-field__label">Seed (optional)</span>
            <input value={seed} maxLength={SEED_MAX} onChange={(e) => { setSeed(e.target.value); setOutcome(null); setApplied(false); }} aria-invalid={!seedValid} />
            {!seedValid ? <span className="ct-field__error">Use letters, numbers, spaces and . : - only.</span> : <span className="ct-field__hint">The same seed draws the same fixtures again.</span>}
          </label>
        </div>
        <div className="tm-actions">
          <button type="button" className="ct-btn ct-btn--outline" disabled={busy || !seedValid} onClick={() => void run(true)}>
            {busy && !applied ? "Working…" : "Preview"}
          </button>
          <button type="button" className="ct-btn ct-btn--primary" disabled={busy || !seedValid || !previewed} onClick={() => void run(false)}>
            Generate fixtures
          </button>
        </div>
        <p className="ct-note">Preview shows the draw without saving it. Nothing is saved until you press Generate fixtures.</p>
      </section>
      </WritesClosed>

      {error ? (
        <div role="alert" data-testid="generate-refused">
          {error.title ? <h2 className="ct-card__title">{error.title}</h2> : null}
          <ErrorCallout message={error.message} />
        </div>
      ) : null}

      {applied && outcome ? (
        <div className="ct-callout" role="status" data-testid="generate-success">
          <span className="ct-callout__bar" aria-hidden />
          <p>
            Fixtures saved. <Link className="ct-link" to={`/tournaments/${t.id}/matches`}>View matches</Link> or{" "}
            <Link className="ct-link" to={`/tournaments/${t.id}/schedule`}>schedule them</Link>.
          </p>
        </div>
      ) : null}

      {outcome?.kind === "one" ? (
        <section className="ct-card" aria-label="Preview">
          <h2 className="ct-card__title">{applied ? "Saved fixtures" : "Preview"}</h2>
          <PreviewBody result={outcome.result} />
        </section>
      ) : null}
      {outcome?.kind === "all" ? (
        <section className="ct-card" aria-label="Preview">
          <h2 className="ct-card__title">{applied ? "Saved fixtures" : "Preview"}</h2>
          <p className="ct-note">{outcome.matches} matches in all.</p>
          {outcome.areas.map((a) =>
            a.ok ? (
              <div key={a.areaId ?? a.areaName} className="tm-preview-group">
                <h3>{a.areaName}</h3>
                <PreviewBody result={a} />
              </div>
            ) : (
              <div key={a.areaId} className="tm-preview-group">
                <h3>{a.areaName}</h3>
                <ErrorCallout message={a.message} />
              </div>
            ),
          )}
        </section>
      ) : null}

      {confirmReplace ? (
        <TwoFactorDialog titleId="gen-replace-title" title="Replace the existing fixtures?" onClose={() => setConfirmReplace(false)} locked={busy}>
          <p className="ct-note">
            Fixtures already exist for this stage. Replacing them deletes every match that has no result and draws them again. Matches with a result are never replaced.
          </p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" disabled={busy} onClick={() => setConfirmReplace(false)}>
              Keep the existing fixtures
            </button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy} onClick={() => void run(pendingPreview, true)}>
              {busy ? "Working…" : "Replace fixtures"}
            </button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </>
  );
}

export default function GenerateFixturesPage() {
  return <TournamentFrame active="matches" back={undefined}>{(t) => <GenerateBody t={t} />}</TournamentFrame>;
}
