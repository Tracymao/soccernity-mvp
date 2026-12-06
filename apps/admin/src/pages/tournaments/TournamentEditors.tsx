// The area and stage editors on Create tournament (TRN-2C). Frames: "6 Create, empty" (7785:167800), "filled"
// (7785:168083), "Paste many" (7785:168325) and "validation errors" (7785:168635). Areas: add one, paste many, rename,
// reorder with the arrows, remove. Stages: name, scope (per area or overall) and format (knockout, groups then
// knockout, round robin), reorder, remove, and a callout offering two suggested stages. There is no field for
// numbers of groups, group size or qualifiers (phase 4). The word for an area is the admin's own label.
import { useState, type ReactNode } from "react";
import TwoFactorDialog from "../two-factor/TwoFactorDialog";
import "../two-factor/twoFactor.css";
import { AREA_NAME_MAX, MAX_AREAS, MAX_STAGES, STAGE_NAME_MAX, type StageFormat, type StageScope } from "../../api/tournaments";
import {
  moveRow,
  newKey,
  parsePastedNames,
  suggestedStages,
  type AreaRow,
  type StageRow,
  type TournamentFormErrors,
} from "./tournamentForm";
import { FORMAT_LABELS, lowerLabel, scopeLabel } from "./tournamentShared";

export function FieldError({ message }: { message: string | undefined }) {
  return message ? (
    <span className="ct-field__error" role="alert">
      {message}
    </span>
  ) : null;
}

export function RowButtons({
  index,
  count,
  name,
  onMove,
  onRemove,
  busy = false,
  before,
  removeLabel,
}: {
  index: number;
  count: number;
  name: string;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  /** TRN-2D3: every button waits while a call is in flight. */
  busy?: boolean;
  /** TRN-2D3: a control between the arrows and the remove button (the Rename button on an area row). */
  before?: ReactNode;
  /** Defaults to "Remove {name}", the Create form's word; the Detail panels say "Delete". */
  removeLabel?: string;
}) {
  return (
    <>
      <button type="button" className="tn-icon-btn" aria-label={`Move ${name} up`} disabled={busy || index === 0} onClick={() => onMove(-1)}>
        ↑
      </button>
      <button
        type="button"
        className="tn-icon-btn"
        aria-label={`Move ${name} down`}
        disabled={busy || index === count - 1}
        onClick={() => onMove(1)}
      >
        ↓
      </button>
      {before}
      <button type="button" className="tn-icon-btn" aria-label={removeLabel ?? `Remove ${name}`} disabled={busy} onClick={onRemove}>
        ✕
      </button>
    </>
  );
}

export function AreaEditor({
  areaLabel,
  areas,
  errors,
  onChange,
}: {
  areaLabel: string;
  areas: AreaRow[];
  errors: TournamentFormErrors["areas"];
  onChange: (next: AreaRow[]) => void;
}) {
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const label = lowerLabel(areaLabel);
  const found = parsePastedNames(text, areas.map((a) => a.name));
  const room = MAX_AREAS - areas.length;

  return (
    <section className="tn-stack" aria-labelledby="tn-areas-title">
      <h3 className="ct-form-section-title" id="tn-areas-title">
        {areaLabel.trim() || "Area"} list
      </h3>
      <p className="ct-field__hint">Add one at a time, or paste a list with one name per line. Order is set with the arrows.</p>
      {areas.length === 0 ? <p className="ct-note">None yet. Add one, or paste many.</p> : null}
      {areas.map((area, index) => (
        <div className="tn-edit-row" key={area.key}>
          <span className="tn-edit-row__index" aria-hidden>
            {index + 1}
          </span>
          <label className="ct-field">
            <span className="tn-sr-only ct-field__label">{`Name of ${label} ${index + 1}`}</span>
            <input
              value={area.name}
              maxLength={AREA_NAME_MAX + 20}
              aria-invalid={errors?.[area.key] ? true : undefined}
              onChange={(e) => onChange(areas.map((a) => (a.key === area.key ? { ...a, name: e.target.value } : a)))}
            />
            <FieldError message={errors?.[area.key]} />
          </label>
          <RowButtons
            index={index}
            count={areas.length}
            name={area.name.trim() || `${label} ${index + 1}`}
            onMove={(delta) => onChange(moveRow(areas, index, delta))}
            onRemove={() => onChange(areas.filter((a) => a.key !== area.key))}
          />
        </div>
      ))}
      <div className="ct-form-actions">
        <button
          type="button"
          className="ct-btn ct-btn--outline"
          disabled={areas.length >= MAX_AREAS}
          onClick={() => onChange([...areas, { key: newKey(), name: "" }])}
        >
          Add {label}
        </button>
        <button type="button" className="ct-btn ct-btn--outline" onClick={() => setPasting(true)}>
          Paste many
        </button>
        <span className="ct-action-hint">{areas.length} added</span>
      </div>

      {pasting ? (
        <TwoFactorDialog titleId="tn-paste-title" title={`Paste ${label} names`} onClose={() => setPasting(false)}>
          <p className="ct-note">Put one name on each line. Blank lines and repeated names are skipped, and the order you paste is kept.</p>
          <label className="ct-field">
            <span className="ct-field__label">Names</span>
            <textarea className="tn-paste" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <p className="ct-field__hint" role="status">
            {found.length} {found.length === 1 ? "name" : "names"} found. They will be added to the end of the list.
            {found.length > room ? ` Only ${room} more can be added.` : ""}
          </p>
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" onClick={() => setPasting(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="tf-btn tf-btn--primary"
              disabled={found.length === 0 || found.length > room}
              onClick={() => {
                onChange([...areas, ...found.map((name) => ({ key: newKey(), name }))]);
                setText("");
                setPasting(false);
              }}
            >
              Add {found.length} {found.length === 1 ? "name" : "names"}
            </button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </section>
  );
}

export function StageEditor({
  areaLabel,
  stages,
  errors,
  onChange,
}: {
  areaLabel: string;
  stages: StageRow[];
  errors: TournamentFormErrors["stages"];
  onChange: (next: StageRow[]) => void;
}) {
  const set = (key: number, patch: Partial<StageRow>) => onChange(stages.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  return (
    <section className="tn-stack" aria-labelledby="tn-stages-title">
      <h3 className="ct-form-section-title" id="tn-stages-title">
        Stages
      </h3>
      <p className="ct-field__hint">The order here is the order the stages are played in.</p>
      {stages.length === 0 ? (
        <>
          <div className="ct-callout">
            <span className="ct-callout__bar" aria-hidden />
            <p>
              <strong>Suggested stages</strong>
              <br />
              {`A knockout in each ${lowerLabel(areaLabel)}, then an overall groups then knockout. You can use these as a starting point and change or remove either.`}
            </p>
          </div>
          <p className="ct-note">No stages yet. Add one, or use the suggested stages.</p>
        </>
      ) : null}
      {stages.map((stage, index) => (
        <div className="tn-stage-card" key={stage.key}>
          <div className="tn-stage-card__head">
            <span>Stage {index + 1}</span>
            <span className="tn-inline">
              <RowButtons
                index={index}
                count={stages.length}
                name={stage.name.trim() || `stage ${index + 1}`}
                onMove={(delta) => onChange(moveRow(stages, index, delta))}
                onRemove={() => onChange(stages.filter((s) => s.key !== stage.key))}
              />
            </span>
          </div>
          <div className="tn-stage-card__fields">
            <label className="ct-field">
              <span className="ct-field__label">Name</span>
              <input
                value={stage.name}
                placeholder="Stage name"
                maxLength={STAGE_NAME_MAX + 20}
                aria-label={`Name of stage ${index + 1}`}
                aria-invalid={errors?.[stage.key] ? true : undefined}
                onChange={(e) => set(stage.key, { name: e.target.value })}
              />
              <FieldError message={errors?.[stage.key]} />
            </label>
            <div className="ct-field" role="group" aria-label={`Scope of stage ${index + 1}`}>
              <span className="ct-field__label">Scope</span>
              <div className="tn-segmented">
                {(["per_area", "overall"] as StageScope[]).map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    aria-pressed={stage.scope === scope}
                    onClick={() => set(stage.key, { scope })}
                  >
                    {scopeLabel(scope, areaLabel)}
                  </button>
                ))}
              </div>
            </div>
            <label className="ct-field">
              <span className="ct-field__label">Format</span>
              <select
                value={stage.format}
                aria-label={`Format of stage ${index + 1}`}
                onChange={(e) => set(stage.key, { format: e.target.value as StageFormat })}
              >
                {(Object.keys(FORMAT_LABELS) as StageFormat[]).map((f) => (
                  <option key={f} value={f}>
                    {FORMAT_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      ))}
      <div className="ct-form-actions">
        <button
          type="button"
          className="ct-btn ct-btn--outline"
          disabled={stages.length >= MAX_STAGES}
          onClick={() => onChange([...stages, { key: newKey(), name: "", scope: "per_area", format: "knockout" }])}
        >
          Add stage
        </button>
        {stages.length === 0 ? (
          <button type="button" className="ct-btn ct-btn--outline" onClick={() => onChange(suggestedStages(areaLabel))}>
            Use suggested stages
          </button>
        ) : null}
      </div>
    </section>
  );
}
