// Closed, custom mechanism: an admin types each entry's score. Changed scores are sent in batches of
// 200 (the API's limit). A score can be changed but not cleared. A moderator only reads.
import { useRef, useState } from "react";
import { SCORE_MAX, SCORES_PER_REQUEST, setCompetitionScores } from "../../api/competitions";
import { AdminApiError } from "../../api/adminClient";
import ResultsStates from "./ResultsStates";
import type { ResultsState } from "./useCompetitionResults";

const ROWS_PER_PAGE = 50;

interface Batch {
  size: number;
  error: string | null;
}

function scoreError(text: string, saved: number | null): string | null {
  if (text.trim() === "") return saved === null ? null : "A score cannot be cleared.";
  return /^\d+$/.test(text.trim()) && Number(text) <= SCORE_MAX ? null : "Whole number, 0 to 1,000,000.";
}

export default function ScoreEntryCard({
  competitionId,
  results,
  canManage,
  busy,
  onMarkReady,
}: {
  competitionId: string;
  results: ResultsState;
  canManage: boolean;
  busy: boolean;
  onMarkReady: () => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [batches, setBatches] = useState<Batch[]>([]);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(0);
  // A second click can arrive before the button has re-rendered as disabled.
  const inFlight = useRef(false);
  // The order is the first read's, so a row does not move when its score is saved.
  const items = results.data?.items ?? [];

  const changed: { entryId: string; score: number }[] = [];
  let invalid = false;
  for (const item of items) {
    const text = drafts[item.entryId];
    if (text === undefined) continue;
    if (scoreError(text, item.score)) invalid = true;
    else if (text.trim() !== "" && Number(text) !== item.score) {
      changed.push({ entryId: item.entryId, score: Number(text) });
    }
  }
  const scored = items.filter((i) => i.score !== null).length;
  const ready =
    results.data !== null &&
    !results.loading &&
    !results.error &&
    scored === items.length &&
    !invalid &&
    changed.length === 0;

  const pages = Math.max(1, Math.ceil(items.length / ROWS_PER_PAGE));
  const shownPage = Math.min(page, pages - 1);
  const shown = items.slice(shownPage * ROWS_PER_PAGE, (shownPage + 1) * ROWS_PER_PAGE);

  async function save() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setBatches([]);
    for (let start = 0; start < changed.length; start += SCORES_PER_REQUEST) {
      const batch = changed.slice(start, start + SCORES_PER_REQUEST);
      let error: string | null = null;
      try {
        await setCompetitionScores(competitionId, batch);
        results.applyScores(new Map(batch.map((s) => [s.entryId, s.score])));
        setDrafts((d) => {
          const next = { ...d };
          for (const s of batch) delete next[s.entryId];
          return next;
        });
      } catch (err) {
        error = err instanceof AdminApiError ? err.message : "Couldn’t save. Please try again.";
      }
      setBatches((all) => [...all, { size: batch.length, error }]);
    }
    setSaving(false);
    inFlight.current = false;
  }

  return (
    <section className="ct-card" aria-labelledby="cp-scores-title">
      <div className="ct-card__head">
        <h2 className="ct-card__title" id="cp-scores-title">
          Scores
        </h2>
        {results.data ? (
          <span className="ct-action-hint">
            {scored} of {items.length} scored
          </span>
        ) : null}
        <button
          type="button"
          className="ct-btn ct-btn--outline ct-btn--sm"
          disabled={results.loading || saving}
          onClick={results.refresh}
        >
          Refresh
        </button>
      </div>
      {canManage ? (
        <p className="ct-note">Whole numbers from 0 to 1,000,000. A saved score can be changed, not cleared.</p>
      ) : null}
      <ResultsStates results={results} />
      {items.length > 0 ? (
        <div className="ct-table cp-scores" role="table" aria-label="Scores">
          <div className="ct-table__row ct-table__row--head" role="row">
            <span role="columnheader">Player</span>
            <span role="columnheader">Club</span>
            <span role="columnheader">Score</span>
          </div>
          {shown.map((item) => {
            const text = drafts[item.entryId] ?? (item.score === null ? "" : String(item.score));
            const problem = scoreError(text, item.score);
            return (
              <div className="ct-table__row" role="row" key={item.entryId}>
                <span className="ct-cell--primary" role="cell">
                  {item.publicName}
                </span>
                <span role="cell">{item.club?.name ?? "—"}</span>
                <span role="cell">
                  {canManage ? (
                    <span className="ct-field">
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Score for ${item.publicName}`}
                        aria-invalid={problem !== null}
                        value={text}
                        disabled={saving || busy}
                        onChange={(e) => setDrafts((d) => ({ ...d, [item.entryId]: e.target.value }))}
                      />
                      {problem ? (
                        <span className="ct-field__error" role="alert">
                          {problem}
                        </span>
                      ) : null}
                    </span>
                  ) : (
                    (item.score ?? "Not scored")
                  )}
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      {pages > 1 ? (
        <div className="ct-form-actions">
          <button
            type="button"
            className="ct-btn ct-btn--outline"
            disabled={shownPage === 0}
            onClick={() => setPage(shownPage - 1)}
          >
            Previous
          </button>
          <span className="ct-action-hint">
            Page {shownPage + 1} of {pages}
          </span>
          <button
            type="button"
            className="ct-btn ct-btn--outline"
            disabled={shownPage >= pages - 1}
            onClick={() => setPage(shownPage + 1)}
          >
            Next
          </button>
        </div>
      ) : null}
      {batches.map((batch, i) =>
        batch.error ? (
          <p className="ct-field__error" role="alert" key={i}>
            Batch {i + 1} ({batch.size} scores) not saved: {batch.error}
          </p>
        ) : (
          <p className="ct-success" role="status" key={i}>
            Batch {i + 1} ({batch.size} scores): Saved
          </p>
        ),
      )}
      {canManage && results.data ? (
        <div className="ct-form-actions">
          <button
            type="button"
            className="ct-btn ct-btn--outline"
            disabled={saving || busy || invalid || changed.length === 0}
            onClick={() => void save()}
          >
            {saving ? "Saving…" : "Save scores"}
          </button>
          <button type="button" className="ct-btn ct-btn--primary" disabled={!ready || saving || busy} onClick={onMarkReady}>
            Mark results ready
          </button>
          {changed.length > 0 ? <span className="ct-action-hint">{changed.length} unsaved</span> : null}
        </div>
      ) : null}
    </section>
  );
}
