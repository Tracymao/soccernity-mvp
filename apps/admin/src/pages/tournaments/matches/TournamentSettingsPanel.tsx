// The three tournament settings (TRN-4C frames 12a to 12c): the largest team sheet, when a team sheet closes, and how long a manager
// has to dispute a result. PATCH admin/tournaments/:id. The route names `superadmin`, so the admin passes it too; no other role is
// shown the panel. Each setting has an "off" state the API stores as null: no limit on the sheet, the sheet never closes, and
// managers cannot dispute. The bounds are the API's; a refusal is shown as it comes (frame 12c).
import { useState } from "react";
import {
  DISPUTE_WINDOW_HOURS_BOUNDS,
  TEAM_SHEET_CLOSES_MINUTES_BOUNDS,
  TEAM_SHEET_MAX_BOUNDS,
  updateTournamentSettings,
  type TournamentSettingsInput,
} from "../../../api/tournamentMatches";
import { getTournament, type TournamentDetail } from "../../../api/tournaments";
import { ErrorCallout, useCanSetTournamentSettings } from "../tournamentShared";
import { refusalText } from "./matchShared";

interface SettingDef {
  key: keyof TournamentSettingsInput;
  title: string;
  offLabel: string;
  onLabel: string;
  unit: string;
  bounds: { min: number; max: number };
  hint: string;
}

const SETTINGS: SettingDef[] = [
  { key: "teamSheetMax", title: "Largest team sheet", offLabel: "No limit", onLabel: "Limit to", unit: "players", bounds: TEAM_SHEET_MAX_BOUNDS, hint: "The most players a manager can put on one team sheet." },
  { key: "teamSheetClosesMinutesBefore", title: "Team sheet closes", offLabel: "Until a result is entered", onLabel: "Closes", unit: "minutes before kick-off", bounds: TEAM_SHEET_CLOSES_MINUTES_BOUNDS, hint: "After this, the manager can no longer change the team sheet." },
  { key: "disputeWindowHours", title: "Dispute window", offLabel: "Managers cannot dispute", onLabel: "Managers can dispute for", unit: "hours after the result", bounds: DISPUTE_WINDOW_HOURS_BOUNDS, hint: "How long after a result is entered a manager can report a problem." },
];

type Draft = Record<SettingDef["key"], string | null>;

const fromTournament = (t: TournamentDetail): Draft => ({
  teamSheetMax: t.teamSheetMax != null ? String(t.teamSheetMax) : null,
  teamSheetClosesMinutesBefore: t.teamSheetClosesMinutesBefore != null ? String(t.teamSheetClosesMinutesBefore) : null,
  disputeWindowHours: t.disputeWindowHours != null ? String(t.disputeWindowHours) : null,
});

export default function TournamentSettingsPanel({ tournament, onUpdated }: { tournament: TournamentDetail; onUpdated: (t: TournamentDetail) => void }) {
  const allowed = useCanSetTournamentSettings();
  const [draft, setDraft] = useState<Draft>(() => fromTournament(tournament));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [touched, setTouched] = useState(false);
  if (!allowed) return null;

  const original = fromTournament(tournament);
  const problems: Partial<Record<SettingDef["key"], string>> = {};
  for (const def of SETTINGS) {
    const v = draft[def.key];
    if (v === null) continue;
    const n = Number(v);
    if (!/^\d+$/.test(v.trim()) || n < def.bounds.min || n > def.bounds.max) problems[def.key] = `Enter a whole number from ${def.bounds.min} to ${def.bounds.max}.`;
  }
  const changed = SETTINGS.filter((d) => draft[d.key] !== original[d.key]);

  async function save() {
    setTouched(true);
    if (Object.keys(problems).length > 0 || changed.length === 0) return;
    const body: TournamentSettingsInput = {};
    for (const def of changed) body[def.key] = draft[def.key] === null ? null : Number(draft[def.key]);
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await updateTournamentSettings(tournament.id, body);
      const fresh = await getTournament(tournament.id);
      onUpdated(fresh);
      setDraft(fromTournament(fresh));
      setSaved(true);
      setTouched(false);
    } catch (err) {
      setError(refusalText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ct-card" aria-labelledby="ts-title" data-testid="tournament-settings">
      <h2 className="ct-card__title" id="ts-title">Match settings</h2>
      <p className="ct-note">These apply to every match in this tournament. Leave a setting on its first choice to keep it off.</p>
      {SETTINGS.map((def) => {
        const value = draft[def.key];
        const on = value !== null;
        return (
          <fieldset className="ct-field" key={def.key}>
            <legend className="ct-field__label">{def.title}</legend>
            <label className="ct-radio-option tm-check">
              <input type="radio" name={def.key} checked={!on} onChange={() => { setDraft({ ...draft, [def.key]: null }); setSaved(false); }} />
              <span>{def.offLabel}</span>
            </label>
            <label className="ct-radio-option tm-check">
              <input type="radio" name={def.key} checked={on} onChange={() => { setDraft({ ...draft, [def.key]: original[def.key] ?? String(def.bounds.min === 0 ? 30 : def.bounds.min) }); setSaved(false); }} />
              <span>{def.onLabel}</span>
              <input aria-label={`${def.title} value`} inputMode="numeric" className="tm-score-input" disabled={!on} value={value ?? ""} onChange={(e) => { setDraft({ ...draft, [def.key]: e.target.value }); setSaved(false); }} />
              <span>{def.unit}</span>
            </label>
            {touched && problems[def.key] ? <span className="ct-field__error" role="alert">{problems[def.key]}</span> : <span className="ct-field__hint">{def.hint}</span>}
          </fieldset>
        );
      })}
      {error ? <ErrorCallout message={error} /> : null}
      {saved ? <p className="ct-success" role="status">Saved.</p> : null}
      <div className="ct-form-actions">
        <button type="button" className="ct-btn ct-btn--primary" disabled={busy || changed.length === 0} onClick={() => void save()}>{busy ? "Saving…" : "Save settings"}</button>
      </div>
    </section>
  );
}
