// The Stages panel on the Tournament detail page (TRN-2D3). Frames (TRN-2D2, "TOURNAMENT (phase 2)" 7775:161943):
// 9a Draft, editable (7806:167879) and 10a name required (7806:170613); from Open onwards the same list is
// read-only with one line (9b to 9h, for example 7806:168306).
//
// The API changes stages only while the tournament is a Draft (STAGE_EDIT_STATUSES), and only for an editor or
// superadmin; a moderator sees the list and no control. A card is saved on its own ("Save changes", the API edits
// one stage at a time); the arrows and the remove button act at once. A stage added with "Add stage" is a card that
// is not stored until it is saved. No fields for groups, group size or qualifiers (phase 4).
import { useState } from "react";
import {
  addStage,
  deleteStage,
  MAX_STAGES,
  STAGE_EDIT_STATUSES,
  STAGE_NAME_MAX,
  updateStage,
  type StageFormat,
  type StageInput,
  type StageScope,
  type TournamentDetail,
  type TournamentStage,
} from "../../api/tournaments";
import { FieldError, RowButtons } from "./TournamentEditors";
import { FORMAT_LABELS, messageOf, scopeLabel } from "./tournamentShared";

interface Props {
  tournament: TournamentDetail;
  canManage: boolean;
  onUpdated: (next: TournamentDetail) => void;
}

const NEW_STAGE: StageInput = { name: "", scope: "per_area", format: "knockout" };
const NEW = "new";

function nameProblem(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Give this stage a name.";
  if (trimmed.length > STAGE_NAME_MAX) return `Use ${STAGE_NAME_MAX} characters or fewer.`;
  return undefined;
}

export default function TournamentStagesPanel({ tournament: t, canManage, onUpdated }: Props) {
  const editable = canManage && STAGE_EDIT_STATUSES.includes(t.status);
  const [busy, setBusy] = useState(false);
  // Unsaved edits by stage id; a stage with no entry is as stored.
  const [drafts, setDrafts] = useState<Record<string, StageInput>>({});
  const [adding, setAdding] = useState<StageInput | null>(null);
  // A validation message sits under the Name field; an API refusal sits under the card. Both by stage id (or NEW).
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [cardErrors, setCardErrors] = useState<Record<string, string>>({});

  const atLimit = t.stages.length >= MAX_STAGES;
  const valueOf = (s: TournamentStage): StageInput => drafts[s.id] ?? { name: s.name, scope: s.scope, format: s.format };
  const changed = (s: TournamentStage) => {
    const v = drafts[s.id];
    return v !== undefined && (v.name !== s.name || v.scope !== s.scope || v.format !== s.format);
  };

  const without = <V,>(map: Record<string, V>, key: string) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key)) as Record<string, V>;
  const forget = (key: string) => {
    setFieldErrors((e) => without(e, key));
    setCardErrors((e) => without(e, key));
  };

  async function run(key: string, work: () => Promise<TournamentDetail>) {
    setBusy(true);
    setCardErrors((e) => without(e, key));
    try {
      onUpdated(await work());
      return true;
    } catch (err) {
      const message = messageOf(err);
      setCardErrors((e) => ({ ...e, [key]: message }));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(stage: TournamentStage) {
    const v = valueOf(stage);
    const problem = nameProblem(v.name);
    if (problem) return setFieldErrors((e) => ({ ...e, [stage.id]: problem }));
    setFieldErrors((e) => without(e, stage.id));
    const patch: Partial<StageInput> = {};
    if (v.name.trim() !== stage.name) patch.name = v.name.trim();
    if (v.scope !== stage.scope) patch.scope = v.scope;
    if (v.format !== stage.format) patch.format = v.format;
    if (Object.keys(patch).length === 0) {
      setDrafts((d) => without(d, stage.id));
      return;
    }
    if (await run(stage.id, () => updateStage(t.id, stage.id, patch))) setDrafts((d) => without(d, stage.id));
  }

  async function saveNew() {
    if (!adding) return;
    const problem = nameProblem(adding.name);
    if (problem) return setFieldErrors((e) => ({ ...e, [NEW]: problem }));
    setFieldErrors((e) => without(e, NEW));
    if (await run(NEW, () => addStage(t.id, { ...adding, name: adding.name.trim() }))) setAdding(null);
  }

  // ---- read-only: the stored list, and one line saying why there is nothing to press ----
  if (!editable) {
    return (
      <section className="ct-card" aria-labelledby="tn-stages-title">
        <h2 className="ct-card__title" id="tn-stages-title">
          Stages
        </h2>
        {canManage ? <p className="ct-note">Stages can only be changed while the tournament is a draft.</p> : null}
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
    );
  }

  // ---- editable ----
  function card(opts: {
    key: string;
    number: number;
    value: StageInput;
    onChange: (next: StageInput) => void;
    dirty: boolean;
    onSave: () => void;
    onCancel: () => void;
    arrows?: { index: number; stage: TournamentStage };
  }) {
    const { key, number, value, onChange, dirty, onSave, onCancel, arrows } = opts;
    return (
      <div className="tn-stage-card" key={key}>
        <div className="tn-stage-card__head">
          <span>Stage {number}</span>
          {arrows ? (
            <span className="tn-inline">
              <RowButtons
                index={arrows.index}
                count={t.stages.length}
                name={value.name.trim() || arrows.stage.name}
                busy={busy}
                removeLabel={`Delete ${value.name.trim() || arrows.stage.name}`}
                onMove={(delta) => void run(arrows.stage.id, () => updateStage(t.id, arrows.stage.id, { position: arrows.index + delta }))}
                onRemove={() => {
                  void run(arrows.stage.id, () => deleteStage(t.id, arrows.stage.id)).then((ok) => {
                    if (ok) {
                      setDrafts((d) => without(d, arrows.stage.id));
                      forget(arrows.stage.id);
                    }
                  });
                }}
              />
            </span>
          ) : null}
        </div>
        <div className="tn-stage-card__fields">
          <label className="ct-field">
            <span className="ct-field__label">Name</span>
            <input
              value={value.name}
              placeholder="Stage name"
              maxLength={STAGE_NAME_MAX + 20}
              aria-label={`Name of stage ${number}`}
              aria-invalid={fieldErrors[key] ? true : undefined}
              onChange={(e) => onChange({ ...value, name: e.target.value })}
            />
            <FieldError message={fieldErrors[key]} />
          </label>
          <div className="ct-field" role="group" aria-label={`Scope of stage ${number}`}>
            <span className="ct-field__label">Scope</span>
            <div className="tn-segmented">
              {(["per_area", "overall"] as StageScope[]).map((scope) => (
                <button key={scope} type="button" aria-pressed={value.scope === scope} onClick={() => onChange({ ...value, scope })}>
                  {scopeLabel(scope, t.areaLabel)}
                </button>
              ))}
            </div>
          </div>
          <label className="ct-field">
            <span className="ct-field__label">Format</span>
            <select
              value={value.format}
              aria-label={`Format of stage ${number}`}
              onChange={(e) => onChange({ ...value, format: e.target.value as StageFormat })}
            >
              {(Object.keys(FORMAT_LABELS) as StageFormat[]).map((f) => (
                <option key={f} value={f}>
                  {FORMAT_LABELS[f]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {dirty ? (
          <div className="tn-inline tn-stage-card__save">
            <button type="button" className="ct-btn ct-btn--primary ct-btn--sm" disabled={busy} onClick={onSave}>
              Save changes
            </button>
            <button type="button" className="ct-btn ct-btn--outline ct-btn--sm" disabled={busy} onClick={onCancel}>
              Cancel
            </button>
            <span className="ct-action-hint">Unsaved changes</span>
          </div>
        ) : null}
        {cardErrors[key] ? <FieldError message={cardErrors[key]} /> : null}
      </div>
    );
  }

  return (
    <section className="ct-card" aria-labelledby="tn-stages-title">
      <h2 className="ct-card__title" id="tn-stages-title">
        Stages
      </h2>
      <p className="ct-note">The order here is the order the stages are played in. Stages can be changed while the tournament is a draft.</p>
      <div className="tn-stack">
        {t.stages.length === 0 && !adding ? <p className="ct-note">No stages yet. Add at least one stage to open the tournament.</p> : null}
        {t.stages.map((stage, index) =>
          card({
            key: stage.id,
            number: index + 1,
            value: valueOf(stage),
            onChange: (next) => setDrafts((d) => ({ ...d, [stage.id]: next })),
            dirty: changed(stage),
            onSave: () => void save(stage),
            onCancel: () => {
              setDrafts((d) => without(d, stage.id));
              forget(stage.id);
            },
            arrows: { index, stage },
          }),
        )}
        {adding
          ? card({
              key: NEW,
              number: t.stages.length + 1,
              value: adding,
              onChange: setAdding,
              dirty: true,
              onSave: () => void saveNew(),
              onCancel: () => {
                setAdding(null);
                forget(NEW);
              },
            })
          : null}
      </div>
      <div className="tn-inline tn-add-row">
        <button
          type="button"
          className="ct-btn ct-btn--outline"
          disabled={busy || atLimit || adding !== null}
          onClick={() => {
            forget(NEW);
            setAdding({ ...NEW_STAGE });
          }}
        >
          Add stage
        </button>
        <span className="ct-action-hint">
          {t.stages.length} of {MAX_STAGES} added
        </span>
      </div>
      {atLimit ? <FieldError message={`A tournament can have at most ${MAX_STAGES} stages.`} /> : null}
    </section>
  );
}
