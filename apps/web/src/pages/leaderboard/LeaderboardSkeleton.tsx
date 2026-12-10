// Leaderboard loading placeholders (Decision Log #581 page loader, small-fixes PR).
//
// Both shapes REUSE the loaded page's own classes and markup (lb-page, lb-header, lb-tabs, lb-filter-bar,
// lb-table with its real header row), so the container, width, padding, column widths and row heights are the
// loaded ones by construction and nothing shifts when the data arrives. Only the cell contents are grey
// shapes (the shared Skeleton, so prefers-reduced-motion in loading.css still applies). No new colour or style.
import Skeleton from "../../components/loading/Skeleton";
import LeaderboardColumns from "./LeaderboardColumns";
import "./LeaderboardPage.css";

const BOARD_ROWS = 8;

/** The Overall board's table with its real header and grey rows: rank, avatar + name, club, 7-day change, points. */
export function LeaderboardRowsSkeleton({
  isMobile,
  label = "Loading the leaderboard…",
  count = BOARD_ROWS,
}: {
  isMobile: boolean;
  label?: string;
  count?: number;
}) {
  return (
    <div role="status" data-testid="leaderboard-skeleton">
      <span className="sn-visually-hidden">{label}</span>
      <table
        className={isMobile ? "lb-table lb-table--overall lb-table--compact" : "lb-table lb-table--overall"}
        aria-hidden="true"
      >
        <LeaderboardColumns kind="overall" isMobile={isMobile} />
        <thead>
          <tr>
            <th scope="col">{isMobile ? "#" : "Rank"}</th>
            <th scope="col">Player</th>
            {!isMobile && <th scope="col">Club</th>}
            {!isMobile && <th scope="col">7-day change</th>}
            <th scope="col">{isMobile ? "Pts" : "Points"}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: count }, (_, index) => (
            <tr key={index} className="lb-row lb-skeleton-row">
              <td>
                <Skeleton width={18} />
              </td>
              <td>
                <div className="lb-player">
                  <Skeleton variant="circle" width={38} height={38} />
                  <span className="lb-player__text lb-skeleton-name">
                    <Skeleton width={isMobile ? 120 : 160} />
                    {isMobile && <Skeleton width={72} height={10} />}
                  </span>
                </div>
              </td>
              {!isMobile && (
                <td>
                  <Skeleton width={96} />
                </td>
              )}
              {!isMobile && (
                <td>
                  <Skeleton width={36} />
                </td>
              )}
              <td className="lb-points">
                <Skeleton className="lb-skeleton-points" width={44} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The whole page while the first load runs: the same container as the loaded page, the real title, tabs and filter
 * labels, grey boxes where the controls go (same 44px height), and the board skeleton below.
 */
export default function LeaderboardPageSkeleton({ isMobile }: { isMobile: boolean }) {
  return (
    <div className="lb-page" data-testid="leaderboard-page-skeleton">
      <header className="lb-header">
        <div>
          <h1 className="lb-title">Leaderboard</h1>
          <p className="lb-subtitle">See how you stack up against players across Soccernity.</p>
        </div>
        <div className="lb-meta">
          <p>Points update every 15 minutes</p>
          <p className="lb-meta__muted">Overall board, live data, current week</p>
        </div>
      </header>

      <div className="lb-tabs" aria-hidden="true">
        <span className="lb-tab lb-tab--active">Overall</span>
        <span className="lb-tab">Contest</span>
        <span className="lb-tab">Competition</span>
      </div>

      <div className="lb-filter-bar" aria-hidden="true">
        <div className="lb-filter">
          <span className="lb-filter__label">SCOPE</span>
          <Skeleton variant="block" className="lb-skeleton-control lb-skeleton-control--scope" />
        </div>
        <div className="lb-filter">
          <span className="lb-filter__label">CLUB</span>
          <Skeleton variant="block" className="lb-skeleton-control lb-skeleton-control--club" />
        </div>
        <div className="lb-filter">
          <span className="lb-filter__label">TIME PERIOD</span>
          <Skeleton variant="block" className="lb-skeleton-control lb-skeleton-control--period" />
        </div>
      </div>

      <LeaderboardRowsSkeleton isMobile={isMobile} />
    </div>
  );
}
