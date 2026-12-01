// Published results on the competition detail page (R119c): the caller's own place pinned first, the podium
// for places 1 to 3, then the ranked table. The first page comes with the detail; further pages come from
// GET /leaderboard/competition-results.
import { useState } from "react";
import { getLeaderboardCompetitionResults, type CompetitionDetail, type CompetitionResults } from "../../api/competitions";
import { decodeAccessToken, getStoredAccessToken } from "../../lib/session";
import CompetitionResultsTable from "../leaderboard/CompetitionResultsTable";
import Medal from "../leaderboard/Medal";
import { COMPETITION_RESULTS_COPY as copy, PLACEMENT_POINTS } from "./competitionCopy";
import { formatMetric, formatScore, metricHeading, ordinal } from "./resultsFormat";
import "./CompetitionResults.css";

function OwnResult({ results }: { results: CompetitionResults }) {
  const mine = results.mine;
  if (!mine || mine.rank === null) return <p className="competition-note competition-fade">{copy.notPlaced}</p>;
  const { metric } = results;
  return (
    <div className="competition-mine-result competition-fade">
      <Medal rank={mine.rank} />
      <p className="competition-mine-result__title">
        {copy.placed} {ordinal(mine.rank)}
      </p>
      <dl className="competition-mine-result__figures">
        {metric && (
          <div>
            <dt>{metricHeading(metric)}</dt>
            <dd>{formatMetric(metric, mine)}</dd>
          </div>
        )}
        <div>
          <dt>{copy.score}</dt>
          <dd>{formatScore(mine.score)}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function CompetitionResultsSection({
  c,
  results,
}: {
  c: CompetitionDetail;
  results: CompetitionResults;
}) {
  const token = getStoredAccessToken();
  const myUserId = token ? (decodeAccessToken(token)?.sub ?? null) : null;
  const [more, setMore] = useState<CompetitionResults["items"]>([]);
  // The cursor is the last rank shown; null once there is no next page.
  const [cursor, setCursor] = useState<string | null>(
    results.hasMore ? String(results.items[results.items.length - 1]?.rank ?? "") || null : null,
  );
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const rows = [...results.items, ...more];
  const podium = results.items.filter((row) => row.rank !== null && row.rank <= 3);
  const entered = c.myEntries.length > 0;

  async function loadMore() {
    if (!token || !cursor) return;
    setLoading(true);
    setFailed(false);
    try {
      const page = await getLeaderboardCompetitionResults(token, { competitionId: c.id, cursor });
      setMore((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="competition-section competition-results" aria-labelledby="competition-results">
      <h2 className="competition-section__title" id="competition-results">
        {copy.title}
      </h2>

      {entered && <OwnResult results={results} />}

      {!c.leaderboardVisible ? (
        <p className="competition-body">{copy.privatePlacings}</p>
      ) : rows.length === 0 ? (
        <p className="competition-body">{copy.noPlacings}</p>
      ) : (
        <>
          {podium.length > 0 && (
            // DOM order is 1st, 2nd, 3rd; the wide layout alone moves 1st to the middle.
            <ol className="competition-stand" aria-label={copy.podium}>
              {podium.map((row) => (
                <li key={row.entryId} className={`competition-stand__place competition-stand__place--${row.rank}`}>
                  <Medal rank={row.rank as number} />
                  <span className="competition-stand__name">{row.publicName}</span>
                  <span className="competition-stand__points">
                    +{PLACEMENT_POINTS[(row.rank as number) - 1]} {copy.points}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <CompetitionResultsTable rows={rows} metric={results.metric} myUserId={myUserId} label={copy.title} />
          {cursor && (
            <button
              type="button"
              className="competition-button competition-button--quiet"
              onClick={loadMore}
              disabled={loading}
            >
              {loading ? copy.loadingMore : copy.showMore}
            </button>
          )}
          {failed && (
            <p className="competition-note" role="alert">
              {copy.showMoreError}
            </p>
          )}
        </>
      )}
    </section>
  );
}
