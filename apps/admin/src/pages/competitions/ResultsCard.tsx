// Scored and Judged: the preview of what Publish would pay. Published: what was paid. The rows are the
// results endpoint's own; nothing is ranked or pointed here. Removed entries are not in its response.
import ResultsStates from "./ResultsStates";
import type { ResultsState } from "./useCompetitionResults";

export default function ResultsCard({ results, published }: { results: ResultsState; published: boolean }) {
  const { data, loading } = results;
  const items = data?.items ?? [];
  const metric = data?.metric ?? null;
  // Placed entries come first, so the first page holds all three places.
  const placed = items.filter((i) => i.placementPoints !== null).length;

  return (
    <section className="ct-card" aria-labelledby="cp-results-title">
      <div className="ct-card__head">
        <h2 className="ct-card__title" id="cp-results-title">
          {published ? "Results" : "Results preview"}
        </h2>
        {published ? null : (
          <button type="button" className="ct-btn ct-btn--outline ct-btn--sm" disabled={loading} onClick={results.refresh}>
            Refresh
          </button>
        )}
      </div>
      {published ? null : (
        <p className="ct-note">
          Publishing works the places out again from the frozen scores, so they can differ from this preview if an account
          or entry has changed.
        </p>
      )}
      <ResultsStates results={results} />
      {items.length > 0 && placed === 0 ? (
        <p className="ct-note">
          {published ? "Nobody placed. No points were paid." : "Nobody can place. Publishing pays no points."}
        </p>
      ) : null}
      {placed > 0 && placed < 3 ? (
        <p className="ct-note">
          {published ? `Only ${placed} of 3 places were filled.` : `Only ${placed} of 3 places can be filled.`}
        </p>
      ) : null}
      {items.length > 0 ? (
        <div
          className={`ct-table cp-results${metric ? " cp-results--metric" : ""}${published ? "" : " cp-results--preview"}`}
          role="table"
          aria-label="Results"
        >
          <div className="ct-table__row ct-table__row--head" role="row">
            <span role="columnheader">Rank</span>
            <span role="columnheader">Player</span>
            <span role="columnheader">Club</span>
            {metric ? <span role="columnheader">{metric === "accuracy" ? "Accuracy" : "Votes"}</span> : null}
            <span role="columnheader">Score</span>
            {published ? null : <span role="columnheader">Eligible to place</span>}
            <span role="columnheader">{published ? "Points paid" : "Points"}</span>
          </div>
          {items.map((item) => (
            <div
              className={`ct-table__row${item.placementPoints === null ? "" : " cp-results__placed"}`}
              role="row"
              key={item.entryId}
            >
              <span role="cell">{item.rank ?? "—"}</span>
              <span className="ct-cell--primary" role="cell">
                {item.publicName}
              </span>
              <span role="cell">{item.club?.name ?? "—"}</span>
              {metric ? (
                <span role="cell">
                  {metric === "accuracy" ? (item.accuracy === null ? "—" : `${item.accuracy}%`) : (item.votes ?? "—")}
                </span>
              ) : null}
              <span role="cell">{item.score ?? "—"}</span>
              {published ? null : <span role="cell">{item.rank === null ? "No" : "Yes"}</span>}
              <span role="cell">{item.placementPoints === null ? "—" : <strong>+{item.placementPoints}</strong>}</span>
            </div>
          ))}
        </div>
      ) : null}
      {data?.nextCursor ? (
        <div className="ct-form-actions">
          <button type="button" className="ct-btn ct-btn--outline" disabled={loading} onClick={results.loadMore}>
            Load more
          </button>
        </div>
      ) : null}
      {items.some((i) => i.rank === null) ? (
        <p className="ct-note">An entry without a rank takes no place. A player places once, with their best entry.</p>
      ) : null}
    </section>
  );
}
