// The Areas panel on the Tournament detail page (TRN-2D3). Frames (TRN-2D2, "TOURNAMENT (phase 2)" 7775:161943):
// 9a Draft (7806:167879), 9b delete refused (7806:168306), 9c rename duplicate (7806:168686), 9d 200 areas
// (7806:169059), 9e/9f/9g Running, Finished, Cancelled (7806:169593 / 7806:169935 / 7806:170277), 9h Paste many
// (7807:168388).
//
// What shows is what the API allows, by status (AREA_EDIT_STATUSES: Draft or Open, for add, rename, reorder and
// delete alike in the shipped API), and only for an editor or superadmin. A moderator sees the table and no
// control. Every change is one call that answers the whole tournament, so there is no page-wide Save. A refusal is
// shown in the API's own words, under the row or the field it belongs to.
//
// Nothing here names a place, a count or a format: the word for an area is the tournament's `areaLabel`, the limit
// is the API's (MAX_AREAS), and no copy needs a plural of the label.
import { useState } from "react";
import { Link } from "react-router";
import TwoFactorDialog from "../two-factor/TwoFactorDialog";
import "../two-factor/twoFactor.css";
import {
  addAreas,
  AREA_EDIT_STATUSES,
  AREA_NAME_MAX,
  deleteArea,
  MAX_AREAS,
  updateArea,
  type TournamentArea,
  type TournamentDetail,
} from "../../api/tournaments";
import { FieldError, RowButtons } from "./TournamentEditors";
import { parsePastedNames } from "./tournamentForm";
import { STATUS_LABELS, lowerLabel, messageOf } from "./tournamentShared";

interface Props {
  tournament: TournamentDetail;
  canManage: boolean;
  /** What the last call answered: the whole tournament, which replaces the page's copy. */
  onUpdated: (next: TournamentDetail) => void;
}

export default function TournamentAreasPanel({ tournament: t, canManage, onUpdated }: Props) {
  const editable = canManage && AREA_EDIT_STATUSES.includes(t.status);
  const label = lowerLabel(t.areaLabel);
  const [busy, setBusy] = useState(false);
  // One message at a time, owned by the row (area id) or by the add field ("add").
  const [problem, setProblem] = useState<{ key: string; message: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [newName, setNewName] = useState("");
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);

  const atLimit = t.areas.length >= MAX_AREAS;
  const found = parsePastedNames(text, t.areas.map((a) => a.name));

  /** Runs one call. Returns true when it was accepted. */
  async function run(key: string, work: () => Promise<TournamentDetail>, onFail?: (message: string) => void) {
    setBusy(true);
    setProblem(null);
    try {
      onUpdated(await work());
      return true;
    } catch (err) {
      const message = messageOf(err);
      if (onFail) onFail(message);
      else setProblem({ key, message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const move = (area: TournamentArea, index: number, delta: -1 | 1) =>
    run(area.id, () => updateArea(t.id, area.id, { position: index + delta }));

  async function saveRename() {
    if (!renaming) return;
    const name = renaming.name.trim();
    if (!name) return setProblem({ key: renaming.id, message: `Give this ${label} a name.` });
    if (name.length > AREA_NAME_MAX) return setProblem({ key: renaming.id, message: `Use ${AREA_NAME_MAX} characters or fewer.` });
    if (await run(renaming.id, () => updateArea(t.id, renaming.id, { name }))) setRenaming(null);
  }

  async function add() {
    const name = newName.trim();
    if (!name) return;
    if (name.length > AREA_NAME_MAX) return setProblem({ key: "add", message: `Use ${AREA_NAME_MAX} characters or fewer.` });
    if (await run("add", () => addAreas(t.id, [name]))) setNewName("");
  }

  async function addPasted() {
    setPasteError(null);
    const ok = await run("paste", () => addAreas(t.id, found), setPasteError);
    if (ok) {
      setText("");
      setPasting(false);
    }
  }

  const rowProblem = (id: string) =>
    problem?.key === id ? (
      <span className="ct-field__error tn-row-error" role="alert">
        {problem.message}
      </span>
    ) : null;

  return (
    <section className="ct-card" aria-labelledby="tn-areas-title">
      <h2 className="ct-card__title" id="tn-areas-title">
        Teams by {label}
      </h2>
      {editable ? (
        <p className="ct-note">
          Add, rename, reorder or delete areas while the tournament is a draft or open. An area that has entries can’t be deleted.
        </p>
      ) : canManage ? (
        <p className="ct-note">{`This tournament is ${STATUS_LABELS[t.status].toLowerCase()}, so nothing here can be changed.`}</p>
      ) : null}

      {t.areas.length === 0 ? (
        <p className="ct-note">{`Nothing here yet. Add at least one ${label} to open the tournament.`}</p>
      ) : (
        <>
          <p className="ct-note">
            {t.entryCounts.submitted} submitted · {t.entryCounts.approved} approved
          </p>
          <div
            className={`ct-table tn-areas${editable ? " tn-areas--edit" : ""}`}
            role="table"
            aria-label={`Teams by ${label}`}
          >
            <div className="ct-table__row ct-table__row--head" role="row">
              <span aria-hidden />
              <span role="columnheader">{t.areaLabel}</span>
              <span role="columnheader" className="tn-num">
                Submitted
              </span>
              <span role="columnheader" className="tn-num">
                Approved
              </span>
              <span aria-hidden />
              {editable ? <span aria-hidden /> : null}
            </div>
            {t.areas.map((area, index) => {
              const isRenaming = renaming?.id === area.id;
              return (
                <div className="ct-table__row" role="row" key={area.id}>
                  <span className="ct-cell--secondary tn-num" role="cell" aria-hidden>
                    {index + 1}
                  </span>
                  <span className="ct-cell--primary" role="cell">
                    {isRenaming ? (
                      <input
                        className="tn-rename-input"
                        value={renaming.name}
                        maxLength={AREA_NAME_MAX + 20}
                        aria-label={`New name for ${area.name}`}
                        aria-invalid={problem?.key === area.id ? true : undefined}
                        autoFocus
                        onChange={(e) => setRenaming({ id: area.id, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void saveRename();
                          if (e.key === "Escape") {
                            setRenaming(null);
                            setProblem(null);
                          }
                        }}
                      />
                    ) : (
                      area.name
                    )}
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
                  {editable ? (
                    <span role="cell" className="tn-row-controls">
                      {isRenaming ? (
                        <>
                          <button type="button" className="ct-btn ct-btn--outline ct-btn--sm" disabled={busy} onClick={() => void saveRename()}>
                            Save
                          </button>
                          <button
                            type="button"
                            className="ct-btn ct-btn--outline ct-btn--sm"
                            disabled={busy}
                            onClick={() => {
                              setRenaming(null);
                              setProblem(null);
                            }}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <RowButtons
                            index={index}
                            count={t.areas.length}
                            name={area.name}
                            busy={busy}
                            onMove={(delta) => void move(area, index, delta)}
                            before={
                              <button
                                type="button"
                                className="ct-btn ct-btn--outline ct-btn--sm"
                                disabled={busy}
                                aria-label={`Rename ${area.name}`}
                                onClick={() => {
                                  setProblem(null);
                                  setRenaming({ id: area.id, name: area.name });
                                }}
                              >
                                Rename
                              </button>
                            }
                            removeLabel={`Delete ${area.name}`}
                            onRemove={() => void run(area.id, () => deleteArea(t.id, area.id))}
                          />
                        </>
                      )}
                    </span>
                  ) : null}
                  {rowProblem(area.id)}
                </div>
              );
            })}
          </div>
        </>
      )}

      {editable ? (
        <>
          <form
            className="tn-inline tn-add-row"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <label className="ct-field tn-add-row__field">
              <span className="tn-sr-only ct-field__label">{`Name of the new ${label}`}</span>
              <input
                value={newName}
                placeholder={`${t.areaLabel} name`}
                maxLength={AREA_NAME_MAX + 20}
                disabled={atLimit}
                aria-invalid={atLimit || problem?.key === "add" ? true : undefined}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>
            <button type="submit" className="ct-btn ct-btn--outline" disabled={busy || atLimit || newName.trim() === ""}>
              Add {label}
            </button>
            <button
              type="button"
              className="ct-btn ct-btn--outline"
              disabled={busy || atLimit}
              onClick={() => {
                setPasteError(null);
                setPasting(true);
              }}
            >
              Paste many
            </button>
            <span className="ct-action-hint">
              {t.areas.length} of {MAX_AREAS} added
            </span>
          </form>
          {atLimit ? <FieldError message={`A tournament can have at most ${MAX_AREAS} areas.`} /> : null}
          {problem?.key === "add" ? <FieldError message={problem.message} /> : null}
        </>
      ) : null}

      <div className="ct-action-row">
        <Link className="ct-btn ct-btn--outline" to={`/tournaments/${t.id}/entries`}>
          All entries
        </Link>
      </div>

      {pasting ? (
        <TwoFactorDialog titleId="tn-paste-title" title={`Paste ${label} names`} onClose={() => setPasting(false)} locked={busy}>
          <p className="ct-note">Put one name on each line. Blank lines and repeated names are skipped, and the order you paste is kept.</p>
          <label className="ct-field">
            <span className="ct-field__label">Names</span>
            <textarea className="tn-paste" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <p className="ct-field__hint" role="status">
            {found.length} {found.length === 1 ? "name" : "names"} found. They will be added to the end of the list.
          </p>
          <FieldError message={pasteError ?? undefined} />
          <div className="tf-actions">
            <button type="button" className="tf-btn tf-btn--outline" disabled={busy} onClick={() => setPasting(false)}>
              Cancel
            </button>
            <button type="button" className="tf-btn tf-btn--primary" disabled={busy || found.length === 0} onClick={() => void addPasted()}>
              {busy ? "Working…" : `Add ${found.length} ${found.length === 1 ? "name" : "names"}`}
            </button>
          </div>
        </TwoFactorDialog>
      ) : null}
    </section>
  );
}
