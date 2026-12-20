// Loading, error and empty states shared by the score entry table and the results table.
import { ErrorCallout } from "./competitionShared";
import type { ResultsState } from "./useCompetitionResults";

export default function ResultsStates({ results }: { results: ResultsState }) {
  const { data, loading, error, refresh } = results;
  return (
    <>
      {error ? (
        <div>
          <ErrorCallout message={error} />
          <button type="button" className="ct-link ct-link--button" onClick={refresh}>
            Try again
          </button>
        </div>
      ) : null}
      {loading && !data ? (
        <div className="cp-skeleton" role="status" aria-label="Loading entries">
          <span />
          <span />
          <span />
        </div>
      ) : null}
      {data && data.items.length === 0 ? <p className="ct-note">No entries</p> : null}
    </>
  );
}
