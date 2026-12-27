// "Fixtures" card -- desktop-only right-rail region of Community --
// Search & Trending, under "Trends for you". Figma source: desktop
// "Search page with trending topics" (2876:4628) -- card 2876:4648, title
// 2876:4653, refresh icon 2876:4670, rows 2876:4871 (home name / crest /
// kickoff time or score / crest / away name). The mobile frame
// (5780:8581) has no fixtures sidebar, so SearchTrendingPage.tsx only
// mounts this on desktop (nothing is fetched on mobile).
//
// Wired to the existing public GET /sports/fixtures?date= (api/sports.ts,
// the Sports module), date defaulting to today -- same UTC-day
// convention SportsHubPage.tsx's "Today" view uses (todayIso). No new
// endpoint. GET /sports/fixtures returns every league's matches for the
// day; the first page is cut to the first FIXTURES_COUNT rows (the Figma
// frame shows seven) -- no league is privileged, this is a compact
// "what's on today" glance, not a league table. Full browsing stays on
// /sports-hub.
//
// A row shows the score while the match is live or finished (the frame's
// own top row is the score variant) and the kickoff time otherwise.
// Crests use the vendor's logo when present and a monogram tile
// otherwise -- the same fallback SportsHubPage.tsx's TeamCrest uses. Each
// row links to its match-centre page.
import { safeImageUrl } from "../../lib/safeImageUrl";
import { useCallback } from "react";
import { Link } from "react-router";
import { listFixtures, SportsApiError, type MatchSummary, type TeamRef } from "../../api/sports";
import { formatKickoffTime, monogramFor, todayIso } from "../sports-hub/format";
import LoadingState from "../../components/loading/LoadingState";
import { RailError, RailUpdated, RefreshButton, useRailFeed } from "./RailRefresh";

export const FIXTURES_COUNT = 7;

function Crest({ team }: { team: TeamRef }) {
  const safeLogo = safeImageUrl(team.logo);
  if (safeLogo) {
    return <img className="fixtures-card__crest" src={safeLogo} alt="" aria-hidden="true" />;
  }
  return (
    <span className="fixtures-card__crest fixtures-card__crest--mono" aria-hidden="true">
      {monogramFor(team.name)}
    </span>
  );
}

function hasScore(match: MatchSummary): boolean {
  return (
    (match.status === "live" || match.status === "finished") &&
    match.homeScore !== null &&
    match.awayScore !== null
  );
}

function describeError(err: unknown): string {
  return err instanceof SportsApiError ? err.message : "Couldn't load fixtures right now.";
}

// One match, linking to its match centre. Also used by the Sport tab (SportTab.tsx).
export function FixtureRow({ match }: { match: MatchSummary }) {
  return (
    <li className="fixtures-card__row">
      <Link to={`/sports-hub/matches/${match.id}`} className="fixtures-card__link">
        <span className="fixtures-card__team fixtures-card__team--home">{match.homeTeam.name}</span>
        <Crest team={match.homeTeam} />
        <span className="fixtures-card__time">
          {hasScore(match) ? `${match.homeScore} - ${match.awayScore}` : formatKickoffTime(match.kickoffTime)}
        </span>
        <Crest team={match.awayTeam} />
        <span className="fixtures-card__team fixtures-card__team--away">{match.awayTeam.name}</span>
      </Link>
    </li>
  );
}

export default function FixturesPanel() {
  const fetchFixtures = useCallback(async () => (await listFixtures(todayIso())).items.slice(0, FIXTURES_COUNT), []);
  const feed = useRailFeed(fetchFixtures, undefined, describeError);
  const items: MatchSummary[] = feed.data ?? [];
  const state = feed.status;

  return (
    <section className="trends-card" aria-labelledby="fixtures-title">
      <header className="trends-card__header">
        <div className="trends-card__heading">
          <h2 id="fixtures-title" className="trends-card__title">
            Fixtures
          </h2>
          <RailUpdated updatedAt={feed.updatedAt} />
        </div>
        <RefreshButton label="Refresh fixtures" refreshing={feed.refreshing} onRefresh={feed.refresh} />
      </header>

      {state === "loading" && items.length === 0 && (
        <LoadingState variant="section" className="trends-card__status" label="Loading fixtures…" />
      )}

      <RailError message={feed.error} />

      {state === "loaded" && items.length === 0 && !feed.error && (
        <p className="trends-card__status" role="status">
          No fixtures today.
        </p>
      )}

      {items.length > 0 && (
        <ul className="trends-card__list">
          {items.map((match) => (
            <FixtureRow key={match.id} match={match} />
          ))}
        </ul>
      )}
    </section>
  );
}
