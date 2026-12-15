// The published places of one competition: the generic RANK / PLAYER / CLUB / metric / SCORE table
// (Decision Log #72), shared by the Leaderboard's Competition tab and the competition detail page (R119c).
// On mobile it is the Overall board's compact row: rank, player with the club under the name, score with the
// metric under it. Ranks are the stored places and are never renumbered (Decision Log #662).
import type { CompetitionMetric, CompetitionResultRow } from "../../api/competitions";
import { useIsMobile } from "../../layout/useIsMobile";
import { COMPETITION_RESULTS_COPY as copy } from "../competitions/competitionCopy";
import { formatMetric, formatScore, metricHeading } from "../competitions/resultsFormat";
import LeaderboardColumns from "./LeaderboardColumns";
import Medal from "./Medal";
import "./LeaderboardPage.css";
import DefaultAvatar from "../../components/DefaultAvatar/DefaultAvatar";

export default function CompetitionResultsTable({
  rows,
  metric,
  myUserId,
  label,
}: {
  rows: CompetitionResultRow[];
  /** Null for a competition scored by hand: the table has no metric column. */
  metric: CompetitionMetric;
  myUserId: string | null;
  label: string;
}) {
  const isMobile = useIsMobile();
  return (
    <table
      className={isMobile ? "lb-table lb-table--results lb-table--compact" : "lb-table lb-table--results"}
      aria-label={label}
    >
      <LeaderboardColumns kind="results" isMobile={isMobile} hasMetric={metric !== null} />
      <thead>
        <tr>
          <th scope="col">{isMobile ? "#" : copy.rank}</th>
          <th scope="col">{copy.player}</th>
          {!isMobile && <th scope="col">{copy.club}</th>}
          {!isMobile && metric && <th scope="col">{metricHeading(metric)}</th>}
          <th scope="col">{copy.score}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const isYou = row.userId === myUserId;
          const clubName = row.club?.name ?? "—";
          return (
            <tr key={row.entryId} className={isYou ? "lb-row lb-row--you" : "lb-row"}>
              <td>{row.rank !== null && <Medal rank={row.rank} />}</td>
              <td>
                <div className="lb-player">
                  <span className="lb-avatar" aria-hidden="true">
                    <DefaultAvatar />
                  </span>
                  <span className="lb-player__text">
                    <span className="lb-player__name">
                      <span className="lb-player__name-text" title={row.publicName}>
                        {row.publicName}
                      </span>
                      {isYou && <span className="lb-you-tag">{copy.you}</span>}
                    </span>
                    {isMobile && <span className="lb-player__handle" title={clubName}>
                        {clubName}
                      </span>}
                  </span>
                </div>
              </td>
              {!isMobile && <td className="lb-club" title={clubName}>
                  {clubName}
                </td>}
              {!isMobile && metric && <td>{formatMetric(metric, row)}</td>}
              <td className="lb-points">
                <span className="lb-points__value">{formatScore(row.score)}</span>
                {isMobile && metric && (
                  <span className="lb-points__metric">
                    {formatMetric(metric, row)} {metricHeading(metric).toLowerCase()}
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
