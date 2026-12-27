// Stage settings (TRN-4C frames 11a to 11c): how many groups and of what size, who goes through, the points, the tie-break order, the
// walkover score, the match length and the seeding. PATCH admin/tournaments/:id/stages/:stageId with settings only. The route names
// `superadmin` (the admin passes it); no other role is shown the panel. An empty box means "use the default", which the placeholder
// shows (read from the API's resolved settings, never typed here). Once matches exist the API refuses the fixture-making settings
// (409 `stage_settings_locked_by_fixtures`); the panel says so and the API's own words are shown.
import { useState } from "react";
import {
  SEEDING_MODES,
  STAGE_SETTING_BOUNDS,
  TIE_BREAK_CODES,
  updateStageSettings,
  type StageSettingsValues,
} from "../../../api/tournamentMatches";
import { getTournament, type TournamentDetail, type TournamentStage } from "../../../api/tournaments";
import { ErrorCallout, useCanSetTournamentSettings } from "../tournamentShared";
import { errorCode } from "../../../api/tournamentMatches";
import { refusalText } from "./matchShared";

type NumKey = "groupCount" | "groupSize" | "qualifiersPerGroup" | "bestRunnersUp" | "qualifiersPerArea" | "legs" | "pointsWin" | "pointsDraw" | "pointsLoss" | "walkoverScore" | "matchLengthMinutes";

const BOUNDS: Record<NumKey, { min: number; max: number }> = {
  ...STAGE_SETTING_BOUNDS,
  legs: { min: 1, max: 2 },
  pointsWin: STAGE_SETTING_BOUNDS.points,
  pointsDraw: STAGE_SETTING_BOUNDS.points,
  pointsLoss: STAGE_SETTING_BOUNDS.points,
};

const LABELS: Record<NumKey, string> = {
  groupCount: "Number of groups",
  groupSize: "Teams per group",
  qualifiersPerGroup: "Go through from each group",
  bestRunnersUp: "Best runners-up who also go through",
  qualifiersPerArea: "Go through from each area",
  legs: "Legs per tie",
  pointsWin: "Points for a win",
  pointsDraw: "Points for a draw",
  pointsLoss: "Points for a loss",
  walkoverScore: "Walkover counts as (goals to none)",
  matchLengthMinutes: "Match length (minutes)",
};

const TIE_LABELS: Record<string, string> = {
  goal_difference: "Goal difference",
  goals_for: "Goals scored",
  head_to_head_points: "Head-to-head points",
  head_to_head_goal_difference: "Head-to-head goal difference",
  wins: "Most wins",
  fewest_goals_against: "Fewest goals conceded",
};

const SEEDING_LABELS: Record<string, string> = { random: "Random draw", by_entry_order: "Order of entry", manual: "Set by hand" };

function fieldsFor(stage: TournamentStage): NumKey[] {
  const list: NumKey[] = [];
  if (stage.format === "groups_knockout") list.push("groupCount", "groupSize", "qualifiersPerGroup", "bestRunnersUp");
  else if (stage.scope === "per_area") list.push("qualifiersPerArea");
  list.push("legs", "pointsWin", "pointsDraw", "pointsLoss", "walkoverScore", "matchLengthMinutes");
  return list;
}

function StageForm({ tournament, stage, onUpdated }: { tournament: TournamentDetail; stage: TournamentStage; onUpdated: (t: TournamentDetail) => void }) {
  const saved = stage.settings;
  const resolved = stage.resolvedSettings;
  const savedNums = (): Record<string, string> => Object.fromEntries(fieldsFor(stage).map((k) => [k, saved?.[k] != null ? String(saved[k]) : ""]));
  const [nums, setNums] = useState<Record<string, string>>(savedNums);
  const [tie, setTie] = useState<string[] | null>(saved?.tieBreakers ?? null);
  const [seeding, setSeeding] = useState<string>(saved?.seedingMode ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [ok, setOk] = useState(false);
  const [touched, setTouched] = useState(false);
  // When the stage's stored settings change (after a save, or a change made elsewhere) the boxes show what is stored. The form is
  // not remounted for this, so "Saved." stays on screen.
  const savedKey = JSON.stringify(saved ?? null);
  const [shown, setShown] = useState(savedKey);
  if (savedKey !== shown) {
    setShown(savedKey);
    setNums(savedNums());
    setTie(saved?.tieBreakers ?? null);
    setSeeding(saved?.seedingMode ?? "");
  }

  const fields = fieldsFor(stage);
  const problems: Record<string, string> = {};
  for (const k of fields) {
    const v = (nums[k] ?? "").trim();
    if (v === "") continue;
    if (!/^\d+$/.test(v) || Number(v) < BOUNDS[k].min || Number(v) > BOUNDS[k].max) problems[k] = `Enter a whole number from ${BOUNDS[k].min} to ${BOUNDS[k].max}, or leave it empty for the default.`;
  }

  async function save() {
    setTouched(true);
    if (Object.keys(problems).length > 0) return;
    const patch: Partial<StageSettingsValues> = {};
    for (const k of fields) {
      const next = nums[k].trim() === "" ? null : Number(nums[k]);
      if (next !== (saved?.[k] ?? null)) patch[k] = next;
    }
    if (JSON.stringify(tie) !== JSON.stringify(saved?.tieBreakers ?? null)) patch.tieBreakers = tie;
    if ((seeding || null) !== (saved?.seedingMode ?? null)) patch.seedingMode = seeding || null;
    if (Object.keys(patch).length === 0) return;
    setBusy(true);
    setError(null);
    setLocked(false);
    setOk(false);
    try {
      await updateStageSettings(tournament.id, stage.id, patch);
      onUpdated(await getTournament(tournament.id));
      setOk(true);
      setTouched(false);
    } catch (err) {
      const code = errorCode(err);
      setLocked(code === "stage_settings_locked_by_fixtures" || code === "stage_settings_locked_by_progression");
      setError(refusalText(err));
    } finally {
      setBusy(false);
    }
  }

  const moveTie = (i: number, by: -1 | 1) => {
    if (!tie) return;
    const j = i + by;
    if (j < 0 || j >= tie.length) return;
    const next = [...tie];
    [next[i], next[j]] = [next[j], next[i]];
    setTie(next);
    setOk(false);
  };
  const usesTable = stage.format !== "knockout";

  return (
    <section className="ct-card" aria-label={`Settings for ${stage.name}`} data-testid={`stage-settings-${stage.id}`}>
      <h3 className="ct-card__title">{stage.name}: match settings</h3>
      <div className="tm-grid">
        {fields.map((k) => (
          <label className="ct-field" key={k}>
            <span className="ct-field__label">{LABELS[k]}</span>
            <input inputMode="numeric" value={nums[k]} placeholder={resolved && resolved[k] != null ? `Default ${resolved[k]}` : "Default"} onChange={(e) => { setNums({ ...nums, [k]: e.target.value }); setOk(false); }} aria-invalid={touched && !!problems[k]} />
            {touched && problems[k] ? <span className="ct-field__error" role="alert">{problems[k]}</span> : null}
          </label>
        ))}
        <label className="ct-field">
          <span className="ct-field__label">Seeding</span>
          <select value={seeding} onChange={(e) => { setSeeding(e.target.value); setOk(false); }}>
            <option value="">Default{resolved ? ` (${SEEDING_LABELS[resolved.seedingMode] ?? resolved.seedingMode})` : ""}</option>
            {SEEDING_MODES.map((m) => (<option key={m} value={m}>{SEEDING_LABELS[m]}</option>))}
          </select>
        </label>
      </div>
      {usesTable ? (
        <fieldset className="ct-field">
          <legend className="ct-field__label">When teams are level on points</legend>
          <label className="tm-check">
            <input type="checkbox" checked={tie === null} onChange={(e) => { setTie(e.target.checked ? null : [...(resolved?.tieBreakers ?? TIE_BREAK_CODES)]); setOk(false); }} />
            <span>Use the default order</span>
          </label>
          {tie ? (
            <ol className="tm-order" aria-label="Tie-break order">
              {tie.map((code, i) => (
                <li key={code}>
                  <span className="tm-order__pos">{i + 1}</span>
                  <span className="tm-order__name">{TIE_LABELS[code] ?? code}</span>
                  <button type="button" className="ct-btn ct-btn--outline" aria-label={`Move ${TIE_LABELS[code] ?? code} up`} disabled={i === 0} onClick={() => moveTie(i, -1)}>↑</button>
                  <button type="button" className="ct-btn ct-btn--outline" aria-label={`Move ${TIE_LABELS[code] ?? code} down`} disabled={i === tie.length - 1} onClick={() => moveTie(i, 1)}>↓</button>
                  <button type="button" className="ct-link ct-link--button" onClick={() => { setTie(tie.filter((c) => c !== code)); setOk(false); }}>Remove</button>
                </li>
              ))}
            </ol>
          ) : null}
          <span className="ct-field__hint">Points always come first. If teams are still level, staff set the order by hand.</span>
        </fieldset>
      ) : null}
      {locked ? <p className="tm-fields-locked" role="note">Matches already exist for this stage, so the settings that decide how they are made are locked.</p> : null}
      {error ? <ErrorCallout message={error} /> : null}
      {ok ? <p className="ct-success" role="status">Saved.</p> : null}
      <div className="ct-form-actions">
        <button type="button" className="ct-btn ct-btn--primary" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save stage settings"}</button>
      </div>
    </section>
  );
}

export default function StageSettingsPanel({ tournament, onUpdated }: { tournament: TournamentDetail; onUpdated: (t: TournamentDetail) => void }) {
  const allowed = useCanSetTournamentSettings();
  if (!allowed || tournament.stages.length === 0) return null;
  return (
    <>
      {tournament.stages.map((s) => (
        // A new format or scope asks for different fields, so the form starts again.
        <StageForm key={`${s.id}-${s.status}-${s.format}-${s.scope}`} tournament={tournament} stage={s} onUpdated={onUpdated} />
      ))}
    </>
  );
}
